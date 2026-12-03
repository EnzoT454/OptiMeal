"""Client d'évaluation Vynn : quota local durable, sans reprise automatique."""
import json
import os
from datetime import datetime, timezone
from pathlib import Path

import httpx


class VynnClient:
    """Chaque tentative est comptée avant envoi, même si sa réponse est perdue.

    Le dossier est réservé à un seul processus ; le verrou interdit deux tests
    simultanés. Une nouvelle instance reprend le compteur du même dossier.
    """

    def __init__(self, key: str, output: Path, max_calls: int = 100):
        if not key:
            raise ValueError('VYNN_API_KEY absente.')
        if not 1 <= max_calls <= 100:
            raise ValueError('Le plafond doit être compris entre 1 et 100 appels.')
        output.mkdir(parents=True, exist_ok=True)
        self.output = output
        self.max_calls = max_calls
        self.lock = output / '.running'
        fd = os.open(self.lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        os.close(fd)
        self.http = httpx.Client(
            headers={'Authorization': f'Bearer {key}'}, timeout=30,
            follow_redirects=False,
        )

    @property
    def calls(self) -> int:
        path = self.output / 'requests.jsonl'
        return len(path.read_text().splitlines()) if path.exists() else 0

    def request(self, path: str, params: dict | None = None):
        if self.calls >= self.max_calls:
            raise ValueError('Plafond local atteint ; aucun nouvel appel envoyé.')
        number = self.calls + 1
        record = {'number': number, 'path': path, 'params': params,
                  'attempted_at': datetime.now(timezone.utc).isoformat()}
        with (self.output / 'requests.jsonl').open('a') as stream:
            stream.write(json.dumps(record) + '\n')
            stream.flush()
            os.fsync(stream.fileno())
        try:
            response = self.http.get('https://vynn.ai' + path, params=params)
        except httpx.HTTPError:
            raise ValueError('Erreur réseau Vynn ; tentative comptée, aucune reprise automatique.') from None
        try:
            body = response.json()
        except ValueError:
            body = {'non_json_response': response.text[:2000]}
        result = {**record, 'status': response.status_code, 'body': body}
        (self.output / f'response-{number:03}.json').write_text(
            json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8',
        )
        return result

    def close(self):
        self.http.close()
        self.lock.unlink(missing_ok=True)

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.close()
