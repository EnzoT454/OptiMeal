"""Test Vynn sans réseau : quota, reprise et sélection exacte des observations."""
import httpx
import pytest

from backend.app.price_sources.vynn import VynnClient
from backend.cli.ingest_vynn import exact_matches, source_product
from backend.cli import ingest_vynn


def observation(**changes):
    return {'sku': '21004355001_EA', 'product_name': 'Garlic Bulbs, 3-count',
            'banner': {'value': 'maxi'}, 'province': {'value': 'QC'},
            'store': {'value': 'maxi-4540'}, 'size': '90 g', 'price': '1.00',
            'regular_price': None, 'on_sale': False, 'currency': 'CAD',
            'price_captured_at': '2026-12-01T13:02:16Z', **changes}


def test_matches_require_exact_sku_banner_and_province():
    target = {'external_product_id': '21004355001_EA'}
    good = observation()
    results = [observation(sku='other'), observation(banner={'value': 'provigo'}),
               observation(province={'value': 'ON'}), observation(store=None), good]
    assert exact_matches(target, [{'status': 200, 'body': {'results': results}}]) == [good]


def test_newest_observation_wins_for_same_sku_store():
    old = observation(price_captured_at='2026-11-01T13:02:16Z')
    new = observation()
    assert exact_matches({'external_product_id': new['sku']}, [
        {'status': 200, 'body': {'results': [new, old]}}]) == [new]


def test_sale_price_does_not_invent_regular_price_dates_or_format():
    product = source_product(observation(on_sale=True, size=None))
    assert product['price'] is None and product['promo_price'] == '1.00'
    assert product['quantity'] is None and product['unit'] is None
    assert product['valid_from'] is None and product['valid_to'] is None
    assert product['retrieved_at'] == '2026-12-01'
    assert product['store_id'] == 'maxi-4540'


def test_fixed_size_and_current_non_sale_price_are_preserved():
    product = source_product(observation())
    assert (product['quantity'], product['unit'], product['price']) == ('90', 'g', '1.00')
    assert product['promo_price'] is None


def test_quota_is_durable_and_counts_failures_before_network(tmp_path):
    calls = []
    def handler(request):
        calls.append(request)
        # Le registre est déjà écrit quand le réseau est appelé.
        assert len((tmp_path / 'requests.jsonl').read_text().splitlines()) == len(calls)
        raise httpx.ConnectError('network unavailable')
    with VynnClient('test-secret', tmp_path, 1) as client:
        client.http.close()
        client.http = httpx.Client(transport=httpx.MockTransport(handler))
        with pytest.raises(ValueError, match='Erreur réseau'):
            client.request('/v1/stores')
        with pytest.raises(ValueError, match='Plafond'):
            client.request('/v1/stores')
    with VynnClient('test-secret', tmp_path, 1) as client:
        with pytest.raises(ValueError, match='Plafond'):
            client.request('/v1/stores')
    assert len(calls) == 1
    assert 'test-secret' not in (tmp_path / 'requests.jsonl').read_text()


def test_no_retry_on_quota_error_and_no_credentials_in_artifact(tmp_path):
    with VynnClient('test-secret', tmp_path) as client:
        def handler(request):
            assert request.headers['Authorization'] == 'Bearer test-secret'
            return httpx.Response(429, json={'error': {'code': 'rate_limit_exceeded'}})
        client.http.close()
        client.http = httpx.Client(transport=httpx.MockTransport(handler),
                                   headers={'Authorization': 'Bearer test-secret'})
        assert client.request('/v1/stores')['status'] == 429
        assert client.calls == 1
    assert 'test-secret' not in (tmp_path / 'response-001.json').read_text()


def test_concurrent_run_refused_and_invalid_limit_rejected(tmp_path):
    with VynnClient('test-secret', tmp_path):
        with pytest.raises(FileExistsError):
            VynnClient('test-secret', tmp_path)
    with pytest.raises(ValueError):
        VynnClient('test-secret', tmp_path, 101)


def test_replay_without_snapshot_does_not_connect_to_database(tmp_path, monkeypatch):
    def forbidden():
        pytest.fail('Un rejeu ne doit pas ouvrir la base.')
    monkeypatch.setattr(ingest_vynn, 'read_targets', forbidden)
    assert ingest_vynn.main(['--replay', '--output', str(tmp_path)]) == 1


def test_complete_run_and_replay_reuse_responses_without_new_calls(tmp_path, monkeypatch):
    targets = [{'ingredient_id': f'ing_demo_{n}', 'ingredient_name': f'Ingrédient {n}',
                'category': 'Légumes', 'aliases': [], 'external_product_id': f'{n}_EA',
                'product_name': f'Product {n}', 'store_id': '8661'} for n in range(31)]
    monkeypatch.setattr(ingest_vynn, 'read_targets', lambda: targets)
    monkeypatch.setenv('VYNN_API_KEY', 'test-secret')
    calls = []
    def handler(request):
        calls.append(request)
        if request.url.path == '/v1/stores':
            return httpx.Response(200, json={'stores': [], 'total': 0})
        return httpx.Response(200, json={'results': [observation(sku=f'{n}_EA') for n in range(31)]})
    class FakeClient(VynnClient):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            self.http.close()
            self.http = httpx.Client(transport=httpx.MockTransport(handler))
    monkeypatch.setattr(ingest_vynn, 'VynnClient', FakeClient)
    args = ['--output', str(tmp_path)]
    assert ingest_vynn.main(args) == 0
    assert len(calls) == 2
    assert ingest_vynn.main(args) == 0
    assert ingest_vynn.main([*args, '--replay']) == 0
    assert len(calls) == 2
    assert 'test-secret' not in (tmp_path / 'report.json').read_text()
