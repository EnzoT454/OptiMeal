"""Évaluer Vynn sur les 31 SKU Maxi en base, sans écriture PostgreSQL."""
import argparse
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import hashlib
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import quote

from dotenv import dotenv_values
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from backend.app.catalog.common_schemas import CommonCatalog
from backend.app.config import ENV_FILE, load_settings
from backend.app.database import Database
from backend.app.price_sources.vynn import VynnClient

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUTPUT = ROOT / 'data/catalog/vynn/test-maxi'


def save(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def read_targets():
    database = Database(load_settings().database_url)
    try:
        if database.engine is None:
            raise ValueError('DATABASE_URL absente ou invalide.')
        with database.engine.connect() as connection:
            connection.execute(text('SET TRANSACTION READ ONLY'))
            rows = [dict(row) for row in connection.execute(text('''
                SELECT i.id AS ingredient_id, i.name AS ingredient_name,
                       i.category, i.aliases, p.category_id, p.external_product_id,
                       p.name AS product_name, p.store_id, p.url,
                       p.quantity::text AS quantity, p.unit
                FROM ingredient i JOIN product_offer p ON p.ingredient_id = i.id
                WHERE p.retailer = 'maxi' ORDER BY i.id
            ''')).mappings()]
        return rows
    finally:
        database.dispose()


def unwrap(value):
    return value.get('value') if isinstance(value, dict) else value


def exact_matches(target, responses):
    matches = {}
    for response in responses:
        if response['status'] != 200:
            continue
        for row in response.get('body', {}).get('results', []):
            if (row.get('sku') != target['external_product_id']
                    or unwrap(row.get('banner')) != 'maxi'
                    or unwrap(row.get('province')) != 'QC'
                    or not unwrap(row.get('store'))):
                continue
            key = (row['sku'], unwrap(row['store']))
            # Dates ISO UTC renvoyées par Vynn ; conserver la dernière observation.
            if key not in matches or (row.get('price_captured_at') or '') > (
                    matches[key].get('price_captured_at') or ''):
                matches[key] = row
    return list(matches.values())


def money(value):
    if value is None or isinstance(value, bool):
        return None
    try:
        amount = Decimal(str(value))
        return str(amount) if amount.is_finite() and amount >= 0 else None
    except InvalidOperation:
        return None


def source_product(row):
    """Aucune date de promo, ancien format ou prix régulier absent n'est inventé."""
    quantity = unit = None
    size = re.fullmatch(r'\s*(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ea)\s*', row.get('size') or '', re.I)
    if size and Decimal(size[1].replace(',', '.')) > 0:
        quantity = size[1].replace(',', '.')
        unit = {'l': 'L', 'ea': 'unité'}.get(size[2].lower(), size[2].lower())
    captured = row.get('price_captured_at')
    retrieved = datetime.fromisoformat(captured.replace('Z', '+00:00')).date().isoformat() if captured else None
    current, regular = money(row.get('price')), money(row.get('regular_price'))
    on_sale = row.get('on_sale') if isinstance(row.get('on_sale'), bool) else None
    store = unwrap(row['store'])
    sku = row['sku']
    image = row.get('image_url')
    # price = prix de base. Un prix courant en promo sans prix régulier reste
    # uniquement promo_price ; ses dates inconnues empêchent d'affirmer sa validité.
    return {
        'id': ':'.join(quote(v, safe='') for v in ('maxi', store, sku)),
        'retailer': 'maxi', 'store_id': store, 'external_product_id': sku,
        'name': row['product_name'], 'price': regular if regular is not None else (current if on_sale is False else None),
        'promo_price': current if on_sale is True else None,
        'currency': 'CAD', 'quantity': quantity, 'unit': unit,
        'valid_from': None, 'valid_to': None, 'retrieved_at': retrieved,
        'is_promotion': on_sale, 'source': 'vynn', 'url': None,
        'image_url': image if image and image.startswith('https://') else None,
        'image_source': 'vynn' if image and image.startswith('https://') else None,
    }


def load_responses(output):
    return [json.loads(path.read_text()) for path in sorted(output.glob('response-*.json'))]


def write_report(output, targets, responses):
    reference = json.loads((ROOT / 'data/catalog/baseCommune/ingredients.json').read_text())
    categories = reference['categories']
    category_ids = {c['name']: c['id'] for c in categories}
    ingredients, coverage = [], []
    for target in targets:
        rows = exact_matches(target, responses)
        # Devise observée uniquement ; les autres restent dans les réponses brutes.
        products = [source_product(row) for row in rows if row.get('currency') == 'CAD']
        ingredients.append({
            'id': target['ingredient_id'], 'name': target['ingredient_name'],
            'category': target['category'], 'category_id': category_ids[target['category']],
            'aliases': target['aliases'], 'sources': [], 'products': products,
        })
        coverage.append({
            'ingredient_id': target['ingredient_id'], 'name': target['ingredient_name'],
            'requested_sku': target['external_product_id'], 'original_store': target['store_id'],
            'status': 'exact_sku_found' if products else 'not_found_in_returned_results',
            'observations': rows,
            'missing_format': any(p['quantity'] is None for p in products),
        })
    observations = [row for item in coverage for row in item['observations']]
    capture_dates = sorted(row['price_captured_at'] for row in observations if row.get('price_captured_at'))
    inputs = [{'path': str(path.relative_to(ROOT)) if path.is_relative_to(ROOT) else str(path),
               'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}
              for path in [output / 'targets.json', *sorted(output.glob('response-*.json'))]]
    catalog = CommonCatalog.model_validate({
        'schema_version': 'common-catalog-1.0', 'status': 'assembled_from_local_sources',
        'mapping_status': 'proposed', 'inputs': inputs, 'categories': categories,
        'ingredient_count': len(ingredients), 'product_count': sum(len(i['products']) for i in ingredients),
        'ingredients': ingredients,
    })
    save(output / 'catalog.json', catalog.model_dump(mode='json'))
    ledger = output / 'requests.jsonl'
    attempts = len(ledger.read_text().splitlines()) if ledger.exists() else 0
    report = {
        'created_at': datetime.now(timezone.utc).isoformat(), 'province': 'QC', 'retailer': 'maxi',
        'attempts_counted': attempts, 'http_responses': len(responses),
        'matched_ingredients': sum(bool(i['products']) for i in ingredients),
        'target_ingredients': len(targets), 'database_modified': False,
        'direct_sku_lookup_available': False,
        'oldest_observation': capture_dates[0] if capture_dates else None,
        'newest_observation': capture_dates[-1] if capture_dates else None,
        'ingredients_without_format': [c['ingredient_id'] for c in coverage if c['missing_format']],
        'promotion_observations': sum(row.get('on_sale') is True for row in observations),
        'coverage': coverage,
        'limits': [
            'Recherche par nom puis correspondance SKU exacte ; aucun équivalent substitué.',
            'Résultats limités à 100 par recherche ; absence ne prouve pas absence du catalogue.',
            'Succursale Vynn distincte de la succursale originale ; prix non interchangeables.',
            'Dates de validité et limites promotionnelles inconnues.',
            'Formats manquants laissés inconnus ; aucune reprise du format de l’ancienne base.',
            'Les dates de capture ne sont pas des dates de validité.',
        ],
    }
    save(output / 'report.json', report)
    lines = ['# Test Vynn — Maxi Québec', '',
             f"Correspondances exactes : **{report['matched_ingredients']}/{len(targets)}** ingrédients.",
             f'Tentatives comptées : **{attempts}/100** (échecs réseau compris).',
             f"Réponses HTTP conservées : **{len(responses)}**.",
             'Base PostgreSQL utilisée en lecture seule.',
             f"Observations : du {report['oldest_observation']} au {report['newest_observation']}.", '',
             '| Ingrédient | SKU demandé | Prix courant CAD | Format Vynn | Magasin Vynn | Observé le (UTC) |',
             '| --- | --- | --- | --- | --- | --- |']
    for item in coverage:
        if not item['observations']:
            lines.append(f"| {item['name']} | {item['requested_sku']} | Non retrouvé | — | — | — |")
        for row in item['observations']:
            lines.append(f"| {item['name']} | {item['requested_sku']} | {row.get('price') or 'Inconnu'} | "
                         f"{row.get('size') or 'Inconnu'} | {unwrap(row.get('store'))} | {row.get('price_captured_at') or 'Inconnu'} |")
    lines += ['', *['- ' + limit for limit in report['limits']], '']
    (output / 'report.md').write_text('\n'.join(lines), encoding='utf-8')
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument('--max-calls', type=int, default=100)
    parser.add_argument('--replay', action='store_true', help='Recalcul local sans réseau ni clé.')
    args = parser.parse_args(argv)
    output = args.output.resolve()
    try:
        output.mkdir(parents=True, exist_ok=True)
        snapshot = output / 'targets.json'
        if args.replay and not snapshot.exists():
            raise ValueError('Rejeu impossible sans targets.json ; aucune connexion ouverte.')
        targets = json.loads(snapshot.read_text()) if snapshot.exists() else read_targets()
        if len(targets) != 31 or len({t['ingredient_id'] for t in targets}) != 31:
            raise ValueError('Le test exige exactement 31 produits pour 31 ingrédients Maxi.')
        if not snapshot.exists():
            save(snapshot, targets)
        responses = load_responses(output)
        if not args.replay:
            key = os.environ.get('VYNN_API_KEY', dotenv_values(ENV_FILE).get('VYNN_API_KEY'))
            with VynnClient(key, output, args.max_calls) as client:
                def fetch(path, params):
                    previous = next((r for r in responses if r['path'] == path and r['params'] == params
                                     and r['status'] == 200), None)
                    if previous:
                        return previous
                    result = client.request(path, params)
                    responses.append(result)
                    if result['status'] != 200:
                        raise ValueError(f"Vynn HTTP {result['status']} ; arrêt sans reprise automatique.")
                    if not isinstance(result['body'], dict) or (
                            path.endswith('/search') and not isinstance(result['body'].get('results'), list)):
                        raise ValueError('Réponse Vynn inattendue ; arrêt pour inspection.')
                    return result
                try:
                    fetch('/v1/stores', {'province': 'QC', 'banner': 'maxi', 'limit': 100})
                    # Première passe : désignations précises, validation par SKU et enseigne.
                    for target in targets:
                        if exact_matches(target, responses):
                            continue
                        fetch('/v1/products/search', {'q': target['product_name'], 'province': 'QC', 'limit': 100})
                        print(f"{target['ingredient_id']} : {len(exact_matches(target, responses))} correspondance(s) exacte(s)", flush=True)
                    # Deuxième passe : début de la désignation, jamais de substitution automatique.
                    for target in targets:
                        if exact_matches(target, responses):
                            continue
                        query = ' '.join(re.findall(r'[\w%]+', target['product_name'])[:2])
                        fetch('/v1/products/search', {'q': query, 'province': 'QC', 'limit': 100})
                    # Dernier essai sur la fin du nom : « Basmati Rice », par
                    # exemple, si une désignation commerciale complète ne répond pas.
                    for target in targets:
                        if exact_matches(target, responses):
                            continue
                        query = ' '.join(re.findall(r'[\w%]+', target['product_name'])[-2:])
                        fetch('/v1/products/search', {'q': query, 'province': 'QC', 'limit': 100})
                finally:
                    write_report(output, targets, responses)
        report = write_report(output, targets, responses)
        print(f"{report['matched_ingredients']}/31 ingrédients ; {report['attempts_counted']}/100 tentatives ; rapport : {output / 'report.md'}")
        return 0
    except (OSError, ValueError) as exc:
        print(f'Test interrompu : {exc}', file=sys.stderr)
        return 1
    except SQLAlchemyError:
        print('Lecture PostgreSQL impossible ; aucune donnée modifiée.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
