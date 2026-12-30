"""Cart regressions. Reuse the disposable MySQL guard and fixtures."""
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from fastapi.testclient import TestClient

from app.db.session import SessionLocal
from app.main import app
from app.models.catalog import Product, ProductVariant
from test_cart import (
    CART, ITEMS, ORIGIN, add, buyer, customer, pytestmark, studio_parts, variants,
)


def test_invalid_updates_and_session_boundaries(buyer, variants):
    client, _ = buyer
    first, _ = variants
    snapshot = add(client, first, 2).json()
    path = f"{ITEMS}/{snapshot['items'][0]['lineId']}"
    with TestClient(app, headers=ORIGIN) as guest:
        assert guest.patch(path, json={"quantity": 1}).status_code == 401
        assert guest.delete(path).status_code == 401
        assert guest.post(path + "/service", json={}).status_code == 401
    for invalid in (None, -1, 0, 2**31, 1.1, "2", True, [], {}):
        assert client.patch(path, json={"quantity": invalid}).status_code == 422
    for invalid in (None, -1, 0, 2**63, 1.1, "2", True, [], {}):
        assert client.post(ITEMS, json={"quantity": 1, "variantId": invalid}).status_code == 422
    for field in ("lineId", "unitPrice", "variantId", "discount", "userId"):
        assert client.patch(path, json={"quantity": 1, field: 2}).status_code == 422
    for invalid in ("0", "-1", "bad", str(2**63)):
        assert client.delete(f"{ITEMS}/{invalid}").status_code == 422
    assert client.patch(path, json={"quantity": 6}).status_code == 409
    assert client.get(CART).json() == snapshot


def test_simultaneous_delete_and_update_never_resurrect_line(buyer, variants):
    client, _ = buyer
    first, second = variants
    for _ in range(3):
        original = add(client, first).json()["items"][0]
        path = f"{ITEMS}/{original['lineId']}"
        start = Barrier(2)

        def update():
            start.wait(timeout=10)
            return client.patch(path, json={"quantity": 3}).status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            task = pool.submit(update)
            start.wait(timeout=10)
            assert client.delete(path).status_code == 200
            assert task.result() in (200, 404)
        assert client.get(CART).json()["items"] == []
    new = add(client, second).json()
    assert client.patch(path, json={"quantity": 2}).status_code == 404
    assert client.delete(path).status_code == 404
    assert client.get(CART).json() == new


def test_design_and_plain_share_stock_but_remain_separate(buyer, variants):
    client, _ = buyer
    first, _, parts = studio_parts(variants)
    with SessionLocal.begin() as db:
        db.get(Product, first.product_id).specifications = {
            "muc_cang_min_kg": 9, "muc_cang_max_kg": 11, "phi_cang_day": 0,
        }
        db.get(ProductVariant, parts[0]).stock = 4
    plain = add(client, first, 2).json()["items"][0]
    design = dict(stringId=parts[0], tension=10, stringColor="Đen", note="A")
    body = dict(variantId=first.id, quantity=1, design=design)
    for _ in range(2):
        assert client.post(ITEMS, json=body).is_success
    design["note"] = "B"
    snapshot = client.post(ITEMS, json=body).json()
    assert [row["quantity"] for row in snapshot["items"]] == [2, 2, 1]
    assert snapshot["subtotal"] == 1100
    assert client.post(ITEMS, json=body).status_code == 409
    assert add(client, first).status_code == 409
    assert client.patch(f"{ITEMS}/{plain['lineId']}", json={"quantity": 3}).status_code == 409
    assert client.get(CART).json() == snapshot
    assert client.post(ITEMS, json=dict(variantId=parts[0], quantity=2)).status_code == 409
    with SessionLocal.begin() as db:
        db.get(ProductVariant, parts[0]).active = False
    invalid = client.get(CART).json()
    assert invalid["subtotal"] == 200
    assert [row["canCheckout"] for row in invalid["items"]] == [True, False, False]
    for row in invalid["items"][1:]:
        assert client.delete(f"{ITEMS}/{row['lineId']}").is_success
    assert client.get(CART).json()["items"] == [plain]


def test_bundle_rolls_back_when_accessory_belongs_to_another_cart(buyer, variants):
    client, _ = buyer
    first, _, parts = studio_parts(variants)
    before = add(client, first, 2).json()
    other, _ = customer()
    with other:
        theirs = other.post(ITEMS, json=dict(variantId=parts[0], quantity=1)).json()
        path = f"{ITEMS}/{before['items'][0]['lineId']}/service"
        body = {"stringLineId": theirs["items"][0]["lineId"], "tension": 10}
        assert client.post(path, json=body).status_code == 409
        assert other.get(CART).json() == theirs
        assert client.get(CART).json() == before


def test_concurrent_add_different_skus_and_customers(buyer, variants):
    client, _ = buyer
    other, _ = customer()
    first, second = variants
    start = Barrier(6)

    def submit(pair):
        start.wait(timeout=10)
        return add(*pair).status_code

    with other, ThreadPoolExecutor(max_workers=6) as pool:
        calls = [(client, first), (client, second), (other, second)] * 2
        assert list(pool.map(submit, calls)) == [200] * 6
        mine = client.get(CART).json()
        assert {i["variantId"]: i["quantity"] for i in mine["items"]} == {first.id: 2, second.id: 2}
        assert mine["subtotal"] == 600
        theirs = other.get(CART).json()
        assert len(theirs["items"]) == 1
        assert theirs["items"][0]["variantId"] == second.id
        assert theirs["subtotal"] == 400


def test_cart_mixed_stock_changes_and_recovery(buyer, variants):
    client, _ = buyer
    first, second = variants
    add(client, first, 4)
    baseline = add(client, second, 2).json()
    path = f"{ITEMS}/{baseline['items'][0]['lineId']}"
    for stock, issue in [(0, "OUT_OF_STOCK"), (2, "INSUFFICIENT_STOCK")]:
        with SessionLocal.begin() as db:
            db.get(ProductVariant, first.id).stock = stock
        result = client.get(CART).json()
        assert result["totalQuantity"] == 6 and result["subtotal"] == 400
        assert result["items"][0]["issueCode"] == issue
        assert result["items"][1] == baseline["items"][1]
        assert client.patch(path, json={"quantity": 3}).status_code == 409
        assert client.get(CART).json() == result
    repaired = client.patch(path, json={"quantity": 2}).json()
    assert repaired["subtotal"] == 600 and repaired["totalQuantity"] == 4
    assert all(i["canCheckout"] for i in repaired["items"])
