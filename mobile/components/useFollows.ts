import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import type { Offer } from '../types/api';
import { followsOffer, getFollows, toggleFollow, unfollow, type Follow } from './follows';
import { useToast } from './Toast';
import { marquerUnePromoVue } from './promosNonVues';

// ---------------------------------------------------------------------
// « +1 » sur l'onglet Suivis : chaque nouveau suivi prévient les écrans qui écoutent.
// OngletsPromos s'en servira pour faire apparaître un « +1 » qui disparaît.
// ---------------------------------------------------------------------
type Ecouteur = () => void;
const ecouteursNouveauSuivi = new Set<Ecouteur>();

export function useNouveauSuivi(ecouteur: Ecouteur) {
  const dernier = useRef(ecouteur);
  dernier.current = ecouteur;
  useEffect(() => {
    const appel = () => dernier.current();
    ecouteursNouveauSuivi.add(appel);
    return () => { ecouteursNouveauSuivi.delete(appel); };
  }, []);
}

function annoncerNouveauSuivi() {
  ecouteursNouveauSuivi.forEach(e => e());
}

// Les trois écrans Promos utilisent le même contrôle d'identité pour leurs suivis.
export function useFollows() {
  const { session, requestSignIn } = useAuth();
  const afficherToast = useToast();
  const userId = session?.user.id ?? null;
  const scopeRef = useRef({ userId });
  if (scopeRef.current.userId !== userId) scopeRef.current = { userId };
  const scope = scopeRef.current;
  const mounted = useRef(true);
  const request = useRef(0);
  const [stored, setStored] = useState<{ userId: string | null; follows: Follow[]; busy: boolean; error: string }>({
    userId, follows: [], busy: false, error: '',
  });
  const current = stored.userId === userId ? stored : { userId, follows: [], busy: false, error: '' };
  const update = useCallback((patch: Partial<typeof stored>) => {
    if (!mounted.current || scopeRef.current !== scope) return;
    setStored(previous => {
      if (!mounted.current || scopeRef.current !== scope) return previous;
      const base = previous.userId === scope.userId ? previous : { userId: scope.userId, follows: [], busy: false, error: '' };
      return { ...base, ...patch };
    });
  }, [scope]);

  const recharger = useCallback(async (offers: Offer[] = []) => {
    if (scopeRef.current !== scope) return;
    const number = ++request.current;
    try {
      const follows = await getFollows(userId, offers);
      if (number === request.current) update({ follows, error: '' });
    } catch {
      if (number === request.current) update({ error: 'Impossible de charger ou convertir tes suivis. Réessaie.' });
    }
  }, [scope, userId, update]);

  useEffect(() => {
    mounted.current = true;
    void recharger();
    return () => { mounted.current = false; request.current++; };
  }, [recharger]);

  // Renvoie true si l'enregistrement a réussi (pour savoir si on affiche le message)
  async function change(operation: () => Promise<Follow[]>): Promise<boolean> {
    if (!mounted.current || scopeRef.current !== scope) return false;
    if (!userId) { requestSignIn('Connecte-toi pour suivre des produits et retrouver tes suivis.'); return false; }
    request.current++;
    update({ busy: true, error: '' });
    try { update({ follows: await operation() }); return true; }
    catch { update({ error: 'Impossible d’enregistrer tes produits suivis. Réessaie.' }); return false; }
    finally { update({ busy: false }); }
  }

  // Cloche ou bouton « Suivre » : change l'état, puis affiche « Ajouté / Retiré » avec « Annuler ».
  async function toggle(offer: Offer) {
    const etaitSuivi = current.follows.some(f => followsOffer(f, offer));
    if (!(await change(() => toggleFollow(userId, offer)))) return;
    if (!etaitSuivi) {
      annoncerNouveauSuivi();
      void marquerUnePromoVue(userId, offer); // déjà sous les yeux : pas de point rouge pour lui
    }
    afficherToast({
      message: etaitSuivi ? 'Retiré de tes suivis' : 'Ajouté à tes suivis',
      icone: etaitSuivi ? 'bell-off-outline' : 'bell-check-outline',
      // Annuler = refaire le même geste, sans nouveau message
      annuler: () => { void change(() => toggleFollow(userId, offer)); },
    });
  }

  // « Ne plus suivre » d'un produit retiré du catalogue (écran Suivis)
  async function retirer(key: string) {
    if (await change(() => unfollow(userId, key))) {
      afficherToast({ message: 'Retiré de tes suivis', icone: 'bell-off-outline' });
    }
  }

  return { ...current, recharger, toggle, retirer };
}