import { ApiError } from './api';
import { listCommand, type ListCommand } from './shoppingLists';

export type AddResource = { id: string; revision: number; items: { id: string }[] };
export type QueuedAdd = { intent: ListCommand; prepared: boolean; rejected?: boolean };
export type AddQueueState = { ready: boolean; busy: boolean; paused: boolean; error: string; entries: QueuedAdd[] };

// Les ajouts sont confirmés localement avant l'envoi, puis envoyés dans l'ordre.
// Seule une commande jamais envoyée peut recevoir la nouvelle révision.
export class ShoppingAddQueue<T extends AddResource> {
  private entries: QueuedAdd[] = [];
  private active = true;
  private ready = false;
  private busy = false;
  private paused = false;
  private error = '';
  private writes: Promise<void> = Promise.resolve();
  constructor(private options: {
    current: () => T | null;
    read: () => Promise<QueuedAdd[]>;
    write: (entries: QueuedAdd[]) => Promise<void>;
    send: (intent: ListCommand) => Promise<T>;
    refresh: () => Promise<T>;
    accept: (value: T) => void;
    changed: (state: AddQueueState) => void;
  }) {}
  private notify() {
    if (this.active) this.options.changed({ ready: this.ready, busy: this.busy, paused: this.paused,
      error: this.error, entries: [...this.entries] });
  }
  private persist() {
    const snapshot = JSON.parse(JSON.stringify(this.entries)) as QueuedAdd[];
    const write = this.writes.then(() => this.options.write(snapshot));
    this.writes = write.catch(() => {});
    return write;
  }
  async load() {
    try {
      const entries = await this.options.read();
      if (!this.active) return;
      this.entries = entries;
      this.paused = entries.length > 0; // Aucune reprise réseau automatique après réouverture.
      this.ready = true;
    } catch { this.error = 'Impossible de lire les ajouts en attente. Rouvre cette liste.'; }
    this.notify();
  }
  dispose() { this.active = false; }
  async enqueue(intent: ListCommand) {
    if (!this.active || !this.ready || this.paused) return false;
    const entry: QueuedAdd = { intent, prepared: false };
    this.entries.push(entry); this.notify();
    try {
      await this.persist();
      if (!this.active) return false;
      void this.drain();
      return true;
    } catch {
      entry.rejected = true;
      this.paused = true; this.error = 'Ajout non confirmé. Reprends les ajouts avant de continuer.';
      this.notify(); return false;
    }
  }
  private async drain() {
    if (this.busy || this.paused || !this.active) return;
    this.busy = true; this.notify();
    try {
      while (this.active && this.entries.length && !this.paused) {
        const entry = this.entries[0];
        if (!entry.prepared) {
          const current = this.options.current();
          if (!current) throw new Error('Recharge la liste avant de reprendre les ajouts.');
          const body = entry.intent.body as { items?: { id: string }[] };
          entry.intent = { ...entry.intent, body: { ...body, expected_revision: current.revision,
            ...(body.items ? { items: [...current.items, body.items[body.items.length - 1]] } : {}) } };
          entry.prepared = true;
        }
        await this.persist();
        if (!this.active) return;
        let result: T;
        try { result = await this.options.send(entry.intent); }
        catch (failure) {
          if (failure instanceof ApiError && [404, 409, 422].includes(failure.status)) entry.rejected = true;
          throw failure;
        }
        if (!this.active) return;
        // Conserver la commande tant que sa suppression locale n'est pas confirmée.
        const remaining = this.entries.slice(1);
        const write = this.writes.then(() => this.options.write(remaining));
        this.writes = write.catch(() => {});
        await write;
        // Des ajouts ont pu arriver pendant la sauvegarde locale.
        this.entries.shift();
        await this.persist();
        if (!this.active) return;
        this.options.accept(result); this.notify();
      }
    } catch (failure) {
      this.paused = true;
      this.error = failure instanceof Error ? failure.message : 'Enregistrement impossible. Reprends les ajouts.';
      await this.persist().catch(() => {});
    } finally { this.busy = false; this.notify(); }
  }
  async resume(discard = false) {
    if (!this.active || !this.ready || this.busy) return;
    this.busy = true; this.notify();
    try {
      const value = await this.options.refresh();
      if (!this.active) return;
      this.options.accept(value);
      if (discard && this.entries[0]?.rejected) this.entries.shift();
      else if (this.entries[0]?.rejected) {
        const head = this.entries[0];
        head.intent = { ...listCommand(head.intent.path, head.intent.body, head.intent.method), label: head.intent.label };
        head.prepared = false; head.rejected = false;
      }
      await this.persist();
      this.error = ''; this.paused = false;
    } catch (failure) { this.error = failure instanceof Error ? failure.message : 'Reprise impossible.'; }
    finally { this.busy = false; this.notify(); }
    if (this.active && !this.paused) await this.drain();
  }
}
