"""Customer checkout against the same disposable MySQL fixtures as the cart."""
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, insert, select, update

from app.db.session import SessionLocal
from app.main import app
from app.models.catalog import ProductVariant
from app.models.shop import order_history, order_items, orders, payments, reservations, roles, users
from app.repositories import cart
from test_cart import CART, ORIGIN, add, buyer, customer, pytestmark, variants

PREVIEW = "/api/v1/checkout/preview"
ORDERS = "/api/v1/orders"
ADDRESS = {"name": "Nguyễn An", "phone": "0901234567", "areaCode": "00004", "detail": "12 Đường A"}


def confirmed(client, selection):
    response = client.post(PREVIEW, json=selection)
    assert response.status_code == 200, response.text
    return {
        **selection, "quoteVersion": response.json()["quoteVersion"],
        "confirmationKey": str(uuid4()), "address": ADDRESS, "confirmed": True,
    }


def test_cart_order_snapshot_and_replay(buyer, variants):
    client, uid = buyer
    first, second = variants
    line = add(client, first, 3).json()["items"][0]
    add(client, second)
    body = confirmed(client, {"source": "CART", "items": [{"lineId": line["lineId"], "quantity": 2}]})
    result = client.post(ORDERS, json=body)
    assert result.status_code == 201, result.text
    assert result.json()["total"] == 200
    assert result.json()["status"] == "CHO_XAC_NHAN"
    assert client.post(ORDERS, json=body).json() == result.json()
    assert client.post(ORDERS, json={**body, "note": "Khác"}).status_code == 409
    remaining = client.get(CART).json()["items"]
    assert [(i["variantId"], i["quantity"]) for i in remaining] == [(first.id, 1), (second.id, 1)]
    with SessionLocal() as db:
        order = db.execute(select(orders).where(orders.c.nguoi_dung_id == uid)).one()
        assert order.email_nhan == db.scalar(select(users.c.email).where(users.c.id == uid))
        assert order.phi_van_chuyen == 0 and order.dia_chi_giao_hang.startswith(ADDRESS["detail"])
        detail = db.execute(select(order_items).where(order_items.c.don_hang_id == order.id)).one()
        assert detail.ma_sku == first.sku and detail.mo_ta_bien_the["image"] == "cover"
        held = db.execute(select(reservations).where(reservations.c.chi_tiet_don_hang_id == detail.id)).one()
        assert held.so_luong == 2 and held.trang_thai == "DANG_GIU"
        assert db.get(ProductVariant, first.id).stock == 5
        assert db.execute(select(order_history).where(order_history.c.don_hang_id == order.id)).one().trang_thai_moi == order.trang_thai
        assert not db.scalar(select(payments.c.id).where(payments.c.don_hang_id == order.id))


def test_checkout_permissions_and_stale_price(buyer, variants):
    client, _ = buyer
    first, _ = variants
    line = add(client, first).json()["items"][0]
    selection = {"source": "CART", "items": [{"lineId": line["lineId"], "quantity": 1}]}
    address_id = client.post("/api/v1/addresses", json=ADDRESS).json()["id"]
    body = confirmed(client, selection)
    body.pop("address")
    body["addressId"] = address_id
    with TestClient(app, headers=ORIGIN) as guest:
        assert guest.post(PREVIEW, json=selection).status_code == 401
        assert guest.post(ORDERS, json=body).status_code == 401
    other, _ = customer()
    with other:
        assert other.post(PREVIEW, json=selection).status_code == 404
        assert other.post(ORDERS, json=body).status_code == 404
    assert client.post(ORDERS, json={**body, "total": 1}).status_code == 422
    assert client.post(ORDERS, json={**body, "confirmed": False}).status_code == 422
    assert client.post(PREVIEW, json={**selection, "items": selection["items"] * 2}).status_code == 422
    with SessionLocal.begin() as db:
        db.execute(update(ProductVariant).where(ProductVariant.id == first.id).values(price=125))
    changed = client.post(ORDERS, json=body)
    assert changed.status_code == 409
    body["quoteVersion"] = changed.json()["detail"]["quote"]["quoteVersion"]
    assert client.get(CART).json()["totalQuantity"] == 1
    assert client.post(ORDERS, json=body).json()["total"] == 125
    assert client.post(ORDERS, json=body).status_code == 201
    assert client.get(CART).json()["items"] == []


def test_rollback_on_cart_failure(buyer, variants, monkeypatch):
    client, uid = buyer
    first, _ = variants
    line = add(client, first).json()["items"][0]
    body = confirmed(client, {"source": "CART", "items": [{"lineId": line["lineId"], "quantity": 1}]})

    def fail(*args):
        raise RuntimeError("cart write failed")

    with monkeypatch.context() as patch:
        patch.setattr(cart, "touch", fail)
        with pytest.raises(RuntimeError, match="cart write failed"):
            client.post(ORDERS, json=body)
    with SessionLocal() as db:
        assert not db.scalar(select(orders.c.id).where(orders.c.nguoi_dung_id == uid))
    assert client.get(CART).json()["items"] == [line]
    assert client.post(ORDERS, json=body).status_code == 201


def test_buy_now_race_and_concurrent_retry(buyer, variants):
    client, _ = buyer
    first, second = variants
    add(client, second)
    selection = {"source": "BUY_NOW", "items": [{"variantId": first.id, "quantity": 5}]}
    body = confirmed(client, selection)
    other, _ = customer()
    with other, ThreadPoolExecutor(max_workers=3) as pool:
        second_body = confirmed(other, selection)
        barrier = Barrier(3)

        def submit(customer_client, payload):
            barrier.wait(timeout=10)
            return customer_client.post(ORDERS, json=payload)

        calls = [pool.submit(submit, client, body), pool.submit(submit, client, body),
                 pool.submit(submit, other, second_body)]
        a, b, c = [call.result() for call in calls]
        assert a.status_code == b.status_code and a.json() == b.json()
        assert sorted([a.status_code, c.status_code]) == [201, 409]
    assert client.get(CART).json()["totalQuantity"] == 1
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(order_items).where(
            order_items.c.bien_the_id == first.id
        )) == 1


ADMIN = "/api/v1/admin/orders"


@pytest.fixture
def manager():
    client, uid = customer()
    with SessionLocal.begin() as db:
        role = db.scalar(select(roles.c.id).where(roles.c.ten_vai_tro == "QUAN_LY"))
        if not role:
            role = db.execute(insert(roles).values(ten_vai_tro="QUAN_LY")).lastrowid
        db.execute(update(users).where(users.c.id == uid).values(vai_tro_id=role))
    with client:
        yield client, uid


def buy(client, item):
    body = confirmed(client, {"source": "BUY_NOW", "items": [{"variantId": item.id, "quantity": 2}]})
    return "/" + str(client.post(ORDERS, json=body).json()["id"])


def advance(admin, path, status, reason=None):
    version = admin.get(ADMIN + path).json()["version"]
    body = {"version": version, "status": status, "reason": reason}
    return admin.patch(ADMIN + path + "/status", json=body)


def test_visibility_and_stock(buyer, variants, manager):
    client, uid = buyer
    admin, actor = manager
    first, _ = variants
    path = buy(client, first)
    assert client.get(ADMIN).status_code == 403
    assert client.patch(ADMIN + path + "/status", json={"version": 0, "status": "DA_HUY"}).status_code == 403
    detail = client.get(ORDERS + path).json()
    assert detail["customerId"] == uid
    assert detail["items"][0]["lineTotal"] == 200
    page = client.get(ORDERS, params={"pageSize": 1, "q": detail["orderCode"]}).json()
    assert page["total"] == page["pageSize"] == 1
    assert page["items"][0]["items"] == detail["items"]
    assert client.get(ORDERS, params={"status": "DA_GIAO"}).json()["total"] == 0
    assert client.get(ORDERS, params={"page": 2, "pageSize": 1}).json()["items"] == []
    assert admin.get(ADMIN, params={"status": "CHO_XAC_NHAN", "q": detail["orderCode"]}).json()["total"] == 1
    cancel = {"version": detail["version"], "reason": "Đổi ý"}
    other, _ = customer()
    with other:
        assert other.get(ORDERS).json()["total"] == 0
        assert other.get(ORDERS + path).status_code == 404
        assert other.get(ORDERS + path + "/history").status_code == 404
        assert other.post(ORDERS + path + "/cancel", json=cancel).status_code == 404
        assert other.post(ORDERS + path + "/reorder", json={"requestKey": str(uuid4())}).status_code == 404
    assert advance(admin, path, "DA_GIAO").status_code == 409
    assert advance(admin, path, "DA_XAC_NHAN").status_code == 200
    with SessionLocal() as db:
        assert db.get(ProductVariant, first.id).stock == 3
    assert client.post(ORDERS + path + "/cancel", json=cancel).status_code == 409
    cancel["version"] = client.get(ORDERS + path).json()["version"]
    with ThreadPoolExecutor(max_workers=2) as pool:
        calls = [pool.submit(client.post, ORDERS + path + "/cancel", json=cancel) for _ in range(2)]
        assert sorted(f.result().status_code for f in calls) == [200, 409]
    with SessionLocal() as db:
        assert db.get(ProductVariant, first.id).stock == 5
    history = admin.get(ADMIN + path + "/history").json()
    assert [e["actorId"] for e in history] == [uid, actor, uid]
    assert client.get(ORDERS + path + "/history").json()[-1]["reason"] is None


def test_missing_delivery_notifies_staff_once(buyer, variants, manager):
    client, _ = buyer
    admin, _ = manager
    path = ORDERS + buy(client, variants[0])
    url = path + "/report-missing"
    data = {"description": "Bảo vệ chưa nhận được kiện hàng.", "version": client.get(path).json()["version"]}
    assert client.post(url, json=data).status_code == 409
    for status in ["DA_XAC_NHAN", "DANG_DONG_GOI", "DANG_GIAO", "DA_GIAO"]:
        assert advance(admin, path[len(ORDERS):], status).is_success
    detail = client.get(path).json()
    assert "REPORT_MISSING" in detail["allowedActions"]
    assert client.post(url, json=data).status_code == 409
    data["version"] = detail["version"]
    assert client.post(url, json={**data, "description": "  "}).status_code == 422
    other, _ = customer()
    with other:
        assert other.post(url, json=data).status_code == 404
    with ThreadPoolExecutor(max_workers=2) as pool:
        calls = [pool.submit(client.post, url, json=data) for _ in range(2)]
        assert [call.result().status_code for call in calls] == [204, 204]
    after = client.get(path).json()
    assert after["deliveryReported"] and "REPORT_MISSING" not in after["allowedActions"]
    assert after["status"] == "DA_GIAO" and after["history"] == detail["history"]
    assert client.get(ORDERS).json()["items"][0]["deliveryReported"]
    inbox = admin.get("/api/v1/admin/notifications").json()
    alerts = [n for n in inbox if detail["orderCode"] in n["text"]]
    assert len(alerts) == 1 and alerts[0]["body"] == data["description"]


def test_delivery_and_receipt(buyer, variants, manager):
    client, _ = buyer
    admin, _ = manager
    path = buy(client, variants[0])
    for status in ["DA_XAC_NHAN", "DANG_DONG_GOI", "DANG_GIAO"]:
        assert advance(admin, path, status).status_code == 200
    assert advance(admin, path, "DA_HUY", "Hủy").status_code == 409
    assert advance(admin, path, "GIAO_THAT_BAI").status_code == 422
    assert advance(admin, path, "GIAO_THAT_BAI", "Vắng nhà").status_code == 200
    assert advance(admin, path, "DANG_GIAO").status_code == 200
    assert advance(admin, path, "DA_GIAO").status_code == 200
    detail = client.get(ORDERS + path).json()
    url = ORDERS + path + "/confirm-receipt"
    assert client.post(url, json={"version": detail["version"]}).status_code == 409
    with SessionLocal.begin() as db:
        db.execute(insert(payments).values(
            don_hang_id=detail["id"], phuong_thuc="COD", so_tien=detail["total"],
            trang_thai="THANH_CONG", ngay_thanh_toan=func.now(),
        ))
    assert advance(admin, path, "HOAN_THANH").status_code == 409
    assert client.post(url, json={"version": detail["version"]}).json()["status"] == "HOAN_THANH"


def test_canceled_order_cannot_be_reordered(buyer, variants, manager):
    client, _ = buyer
    admin, _ = manager
    path = buy(client, variants[0])
    assert advance(admin, path, "DA_HUY", "Theo yêu cầu").status_code == 200
    assert "REORDER" not in client.get(ORDERS + path).json()["allowedActions"]
    assert client.post(ORDERS + path + "/reorder", json={"requestKey": str(uuid4())}).status_code == 409
    assert not client.get(CART).json()["items"]


def test_admin_create_and_partial_reorder(buyer, variants, manager):
    client, uid = buyer
    admin, _ = manager
    body = {"customerId": uid, "items": [{"variantId": v.id, "quantity": 1} for v in variants]}
    quote = admin.post(ADMIN + "/preview", json=body).json()
    body.update(quoteVersion=quote["quoteVersion"], confirmationKey=str(uuid4()), address=ADDRESS, confirmed=True)
    order = admin.post(ADMIN, json=body).json()
    assert order["total"] == 300
    path = "/" + str(order["id"])
    for status in ["DA_XAC_NHAN", "DANG_DONG_GOI", "DANG_GIAO", "DA_GIAO"]:
        assert "REORDER" not in client.get(ORDERS + path).json()["allowedActions"]
        assert client.post(ORDERS + path + "/reorder", json={"requestKey": str(uuid4())}).status_code == 409
        assert advance(admin, path, status).status_code == 200
    with SessionLocal.begin() as db:
        db.execute(insert(payments).values(
            don_hang_id=order["id"], phuong_thuc="COD", so_tien=order["total"],
            trang_thai="THANH_CONG", ngay_thanh_toan=func.now(),
        ))
    detail = client.get(ORDERS + path).json()
    assert "REORDER" not in detail["allowedActions"]
    assert client.post(ORDERS + path + "/reorder", json={"requestKey": str(uuid4())}).status_code == 409
    assert client.post(ORDERS + path + "/confirm-receipt", json={"version": detail["version"]}).is_success
    assert "REORDER" in client.get(ORDERS + path).json()["allowedActions"]
    with SessionLocal.begin() as db:
        db.execute(update(ProductVariant).where(ProductVariant.id == variants[1].id).values(stock=0))
    url = ORDERS + path + "/reorder"
    key = {"requestKey": str(uuid4())}
    result = client.post(url, json=key).json()
    assert len(result["added"]) == len(result["issues"]) == 1
    assert result["cart"]["totalQuantity"] == 1
    assert client.post(url, json=key).json()["replayed"]
    assert client.get(CART).json()["totalQuantity"] == 1
    assert len(client.get(ORDERS + path + "/history").json()) == 6


def test_failed_delivery_requires_inspection_before_restock(buyer, variants, manager):
    client, _ = buyer
    admin, _ = manager
    path = buy(client, variants[0])
    for status in ["DA_XAC_NHAN", "DANG_DONG_GOI", "DANG_GIAO", "GIAO_THAT_BAI"]:
        assert advance(admin, path, status, "Xử lý đơn").status_code == 200
    assert advance(admin, path, "HOAN_HANG", "Đã về").status_code == 422
    with SessionLocal() as db:
        assert db.get(ProductVariant, variants[0].id).stock == 3
    body = {
        "version": admin.get(ADMIN + path).json()["version"], "status": "HOAN_HANG",
        "reason": "Kiểm tra đủ hàng nguyên vẹn", "allReceivedAndResalable": True,
    }
    assert admin.patch(ADMIN + path + "/status", json=body).status_code == 200
    assert admin.patch(ADMIN + path + "/status", json=body).status_code == 409
    with SessionLocal() as db:
        assert db.get(ProductVariant, variants[0].id).stock == 5
