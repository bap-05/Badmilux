"""Integration tests for the disposable MySQL instance in compose.cart-test.yml."""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from os import getenv
from threading import Barrier
from uuid import uuid4

import pytest
from app.api.v1.endpoints import auth
from app.db.session import SessionLocal, engine
from app.main import app
from app.models.catalog import Brand, Category, Product, ProductImage, ProductVariant
from app.models.shop import cart_items, carts, order_items, orders, payments, reservations, roles
from fastapi.testclient import TestClient
from sqlalchemy import func, insert, select, update
from sqlalchemy.exc import IntegrityError

pytestmark = pytest.mark.skipif(
    getenv("BADMILUX_CART_TEST") != "1"
    or engine.url.host != "127.0.0.1"
    or engine.url.database != "badmilux_cart_test",
    reason="Requires the isolated MySQL service in compose.cart-test.yml",
)
CART = "/api/v1/cart"
ITEMS = CART + "/items"
ORIGIN = {"Origin": "http://localhost:5173"}


def customer():
    email = f"{uuid4().hex}@example.com"
    password = uuid4().hex
    with SessionLocal.begin() as db:
        if not db.scalar(select(roles.c.id).where(roles.c.ten_vai_tro == "KHACH")):
            db.execute(insert(roles).values(ten_vai_tro="KHACH"))
        uid = auth.create_customer(
            db, email, "Cart Test", auth.passwords.hash(password)
        )
    client = TestClient(app, headers=ORIGIN)
    result = client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    )
    assert result.status_code == 200
    return client, uid


@pytest.fixture
def buyer():
    client, uid = customer()
    with client:
        yield client, uid


@pytest.fixture
def variants():
    key = uuid4().hex
    with SessionLocal.begin() as db:
        category = Category(slug=key, name=key)
        brand = Brand(name=key)
        product = Product(
            name="Vợt thử",
            description="Test",
            slug=key,
            category=category,
            brand=brand,
            specifications={},
        )
        product.variants = [
            ProductVariant(
                sku=key + label, label=label, price=price, original_price=300, stock=5
            )
            for label, price in [("3U", 100), ("4U", 200)]
        ]
        db.add(product)
        db.flush()
        first, second = product.variants
        db.add(
            ProductImage(
                product_id=product.id,
                variant_id=first.id,
                url="cover",
                position=1,
                is_cover=True,
            )
        )
        db.add(
            ProductImage(
                product_id=product.id, variant_id=second.id, url="4u", position=1
            )
        )
    yield first, second
    # Keep synthetic catalog entries out of the public home/catalog tests.
    with SessionLocal.begin() as db:
        db.execute(update(Brand).where(Brand.id == brand.id).values(active=False))
        db.execute(
            update(Category).where(Category.id == category.id).values(active=False)
        )


def add(client, variant, quantity=1):
    return client.post(ITEMS, json={"variantId": variant.id, "quantity": quantity})


def test_empty_cart_and_sku_quantities(buyer, variants):
    client, uid = buyer
    first, second = variants
    schema = client.get("/openapi.json").json()["components"]["schemas"]
    assert set(schema["AddCartItem"]["required"]) == {"variantId", "quantity"}
    response = client.get(CART)
    assert response.json() == {"items": [], "totalQuantity": 0, "subtotal": 0}
    assert response.headers["cache-control"] == "no-store"
    with SessionLocal() as db:
        assert not db.scalar(select(carts.c.id).where(carts.c.nguoi_dung_id == uid))

    line = add(client, first, 2).json()["items"][0]
    assert add(client, first, 3).json()["items"][0]["lineId"] == line["lineId"]
    both = add(client, second, 2).json()
    assert both["totalQuantity"] == 7
    assert both["subtotal"] == 900
    assert [(i["sku"], i["image"]) for i in both["items"]] == [
        (first.sku, "cover"),
        (second.sku, "4u"),
    ]
    assert both["items"][0]["lineTotal"] == 500
    path = f"{ITEMS}/{line['lineId']}"
    assert client.patch(path, json={"quantity": 1}).json()["subtotal"] == 500
    assert client.delete(path).json()["items"] == [both["items"][1]]
    assert client.delete(path).status_code == 404


def test_cart_is_private_and_rejects_client_pricing(buyer, variants):
    client, _ = buyer
    first, _ = variants
    with TestClient(app, headers=ORIGIN) as guest:
        assert guest.get(CART).status_code == 401
        assert add(guest, first).status_code == 401
    for qty in (0, -1, 1.5, True, "1", 2**31):
        assert add(client, first, qty).status_code == 422
    for extra in ({"unitPrice": 1}, {"userId": 2}, {"discount": 100}):
        assert (
            client.post(
                ITEMS, json={"variantId": first.id, "quantity": 1, **extra}
            ).status_code
            == 422
        )
    assert (
        client.post(ITEMS, json={"variantId": 2**63 - 1, "quantity": 1}).status_code
        == 404
    )
    assert client.get(CART).json()["items"] == []

    line = add(client, first).json()["items"][0]
    path = f"{ITEMS}/{line['lineId']}"
    other, _ = customer()
    with other:
        assert other.get(CART).json()["items"] == []
        add(other, first)
        assert other.patch(path, json={"quantity": 2}).status_code == 404
        assert other.delete(path).status_code == 404
    assert client.patch(path, json={"quantity": 0}).status_code == 422
    assert (
        client.delete(path, headers={"Origin": "https://untrusted.invalid"}).status_code
        == 403
    )
    assert client.get(CART).json()["items"] == [line]
    assert client.post("/api/v1/auth/logout").status_code == 200
    assert client.get(CART).status_code == 401


def test_rejected_first_add_rolls_back_cart_creation(buyer, variants):
    client, uid = buyer
    first, _ = variants
    rejected = add(client, first, 6)
    assert rejected.status_code == 409
    assert rejected.json()["detail"]["issueCode"] == "INSUFFICIENT_STOCK"
    with SessionLocal() as db:
        assert db.scalar(select(carts.c.id).where(carts.c.nguoi_dung_id == uid)) is None
    assert add(client, first, 5).json()["totalQuantity"] == 5


@pytest.mark.parametrize("parent", [Brand, Category])
def test_hidden_catalog_entries_remain_removable(parent, buyer, variants):
    client, _ = buyer
    first, _ = variants
    line = add(client, first).json()["items"][0]
    with SessionLocal.begin() as db:
        product = db.get(Product, first.product_id)
        entry = product.brand if parent is Brand else product.category
        entry.active = False
    hidden = client.get(CART).json()["items"][0]
    assert hidden["issueCode"] == "NOT_FOR_SALE" and not hidden["canCheckout"]
    assert add(client, first).status_code == 409
    assert client.delete(f"{ITEMS}/{line['lineId']}").json()["items"] == []


def test_recheck_price_stock_and_sale_status(buyer, variants):
    client, _ = buyer
    first, second = variants
    line = add(client, first, 4).json()["items"][0]
    path = f"{ITEMS}/{line['lineId']}"
    add(client, second)
    with SessionLocal.begin() as db:
        db.execute(
            update(ProductVariant)
            .where(ProductVariant.id == first.id)
            .values(stock=2, price=150)
        )
    result = client.get(CART).json()
    item = result["items"][0]
    assert (item["quantity"], item["available"], item["unitPrice"]) == (4, 2, 150)
    assert item["issueCode"] == "INSUFFICIENT_STOCK" and not item["canCheckout"]
    assert result["subtotal"] == second.price and result["totalQuantity"] == 5
    assert client.patch(path, json={"quantity": 3}).status_code == 409
    assert client.get(CART).json()["items"][0]["quantity"] == 4
    assert client.patch(path, json={"quantity": 2}).json()["subtotal"] == 500
    with SessionLocal.begin() as db:
        db.execute(
            update(ProductVariant).where(ProductVariant.id == first.id).values(stock=0)
        )
    assert add(client, first).json()["detail"]["issueCode"] == "OUT_OF_STOCK"
    assert client.get(CART).json()["items"][0]["issueCode"] == "OUT_OF_STOCK"
    with SessionLocal.begin() as db:
        db.execute(
            update(ProductVariant)
            .where(ProductVariant.id == first.id)
            .values(active=False)
        )
    assert (
        client.patch(path, json={"quantity": 1}).json()["detail"]["issueCode"]
        == "NOT_FOR_SALE"
    )
    assert client.delete(path).json()["totalQuantity"] == 1
    with SessionLocal.begin() as db:
        db.execute(
            update(Product).where(Product.id == first.product_id).values(active=False)
        )
    assert add(client, second).status_code == 409
    assert client.get(CART).json()["items"][0]["issueCode"] == "NOT_FOR_SALE"


def test_same_available_quantity_as_catalog(buyer, variants):
    client, uid = buyer
    first, _ = variants
    with SessionLocal.begin() as db:
        oid = db.execute(
            insert(orders).values(
                nguoi_dung_id=uid,
                ma_don_hang=uuid4().hex,
                khoa_xac_nhan=uuid4().hex,
                ten_nguoi_nhan="Test",
                so_dien_thoai="0900000000",
                dia_chi_giao_hang="Test",
                email_nhan="test@example.test",
                tien_hang=200,
                tong_tien=200,
                trang_thai="CHO_XAC_NHAN",
            )
        ).lastrowid
        item_id = db.execute(
            insert(order_items).values(
                don_hang_id=oid,
                bien_the_id=first.id,
                ma_sku=first.sku,
                ten_san_pham="Test",
                mo_ta_bien_the={},
                so_luong=2,
                don_gia=100,
            )
        ).lastrowid
        db.execute(
            insert(reservations).values(
                chi_tiet_don_hang_id=item_id,
                so_luong=2,
                trang_thai="DANG_GIU",
                het_han_luc=auth.now() + timedelta(days=1),
            )
        )
    line = add(client, first, 2).json()["items"][0]
    catalog = client.get("/api/v1/products/" + line["slug"]).json()
    assert line["available"] == catalog["variants"][0]["stock"] == 3
    rejected = add(client, first, 2)
    assert rejected.status_code == 409
    assert rejected.json()["detail"]["available"] == 3
    assert client.get(CART).json()["items"] == [line]
    with SessionLocal.begin() as db:
        db.execute(
            update(reservations)
            .where(reservations.c.chi_tiet_don_hang_id == item_id)
            .values(trang_thai="DA_NHA")
        )
    assert add(client, first, 3).json()["totalQuantity"] == 5


def test_concurrent_first_add_and_stock_limit(buyer, variants):
    client, uid = buyer
    first, _ = variants
    barrier = Barrier(4)

    def attempt(_):
        barrier.wait(timeout=10)
        return add(client, first, 2).status_code

    with ThreadPoolExecutor(max_workers=4) as executor:
        results = list(executor.map(attempt, range(4)))
    assert sorted(results) == [200, 200, 409, 409]
    with SessionLocal() as db:
        assert (
            db.scalar(
                select(func.count())
                .select_from(carts)
                .where(carts.c.nguoi_dung_id == uid)
            )
            == 1
        )
    result = client.get(CART).json()
    assert len(result["items"]) == 1 and result["totalQuantity"] == 4


def test_racket_configuration_uniqueness(buyer, variants):
    client, uid = buyer
    first, second = variants
    with SessionLocal.begin() as db:
        cid = db.execute(insert(carts).values(nguoi_dung_id=uid)).lastrowid
        oid = db.execute(
            insert(orders).values(
                nguoi_dung_id=uid,
                ma_don_hang=uuid4().hex,
                khoa_xac_nhan=uuid4().hex,
                ten_nguoi_nhan="Test",
                so_dien_thoai="0900000000",
                dia_chi_giao_hang="Test",
                email_nhan="test@example.test",
                tien_hang=200,
                tong_tien=200,
                trang_thai="CHO_XAC_NHAN",
            )
        ).lastrowid
        for table, fields in [
            (cart_items, {"gio_hang_id": cid}),
            (
                order_items,
                {
                    "don_hang_id": oid,
                    "ma_sku": first.sku,
                    "ten_san_pham": "Test",
                    "mo_ta_bien_the": {},
                    "don_gia": 100,
                },
            ),
        ]:
            line = insert(table).values(**fields, bien_the_id=first.id, so_luong=1)
            for config in (
                {"bien_the_day_id": second.id, "muc_cang_kg": 10.5},
                {"bien_the_day_id": second.id, "muc_cang_kg": 11.5},
                {},
            ):
                db.execute(line.values(**config))
                with pytest.raises(IntegrityError) as error, db.begin_nested():
                    db.execute(line.values(**config))
                assert error.value.orig.args[0] == 1062

    assert add(client, first).is_success
    with SessionLocal() as db:
        assert db.scalars(
            select(cart_items.c.so_luong)
            .where(cart_items.c.gio_hang_id == cid)
            .order_by(cart_items.c.id)
        ).all() == [1, 1, 2]


def studio_parts(variants):
    first, _ = variants
    with SessionLocal.begin() as db:
        racket = db.get(Product, first.product_id)
        racket.category.name = "Vợt cầu lông"
        racket.specifications = {"other": "keep"}
        slug = racket.slug
        parts = []
        for name in ("Dây cước", "Quấn cán"):
            key = uuid4().hex
            p = Product(
                name=name,
                slug=key,
                description="Test",
                brand=racket.brand,
                specifications={},
                category=Category(slug=key, name=name),
            )
            p.variants = [
                ProductVariant(
                    sku=key,
                    label="A",
                    color="Đen",
                    stock=1,
                    price=200,
                    original_price=200,
                )
            ]
            db.add(p)
            db.flush()
            parts.append(p.variants[0].id)
    return first, slug, parts


def assert_studio_total(code, expected):
    with SessionLocal() as db:
        order = db.execute(select(orders).where(orders.c.ma_don_hang == code)).one()
        assert order.phi_van_chuyen == 0
        assert order.tien_hang == order.tong_tien == expected
        payment = db.execute(select(payments).where(payments.c.don_hang_id == order.id)).one()
        assert payment.phuong_thuc == "COD" and payment.so_tien == expected


def test_studio_direct(buyer, variants):
    client, uid = buyer
    first, slug, parts = studio_parts(variants)
    app.dependency_overrides[auth.current] = lambda: {"id": str(uid), "permission": "ADMIN"}
    try:
        assert client.put("/api/v1/studio/settings/" + slug, json=dict(fee=80000, minimum=9, maximum=11)).is_success
    finally:
        del app.dependency_overrides[auth.current]
    before = add(client, variants[1]).json()
    body = {
        "key": str(uuid4()), "name": "Test", "phone": "0900000000", "address": "Địa chỉ",
        "direct": {"variantId": first.id, "price": 1, "design": {
            "stringId": parts[0], "stringColor": "Đen", "tension": 10.5, "note": "abc",
        }},
    }
    url = "/api/v1/studio/checkout"
    assert client.post(url, json=body).status_code == 409
    body["direct"]["price"] = 80300
    result = client.post(url, json=body)
    assert result.is_success, result.text
    assert client.post(url, json=body).json() == result.json()
    assert_studio_total(result.json()["id"], 80300)
    assert client.get(CART).json() == before


def test_studio_cod(buyer, variants):
    client, uid = buyer
    first, slug, parts = studio_parts(variants)
    design = {
        "stringId": parts[0],
        "gripId": parts[1],
        "stringColor": "Đen",
        "gripColor": "Đen",
        "tension": 12,
        "note": "abc",
    }
    payload = {"variantId": first.id, "quantity": 1, "design": design}
    base = "/api/v1/studio/settings"
    route = base + "/" + slug
    assert client.post(ITEMS, json=payload).status_code == 409
    assert client.delete(route).status_code == 403
    assert client.get(base).status_code == 403
    app.dependency_overrides[auth.current] = lambda: {"id": str(uid), "permission": "ADMIN"}
    try:
        for fee in (70000, 80000):
            assert client.put(route, json=dict(fee=fee, minimum=9, maximum=11)).is_success
            entry = next(x for x in client.get(base).json() if x["id"] == slug)
            assert int(entry["settings"]["fee"]) == fee
    finally:
        del app.dependency_overrides[auth.current]
    assert client.post(ITEMS, json=payload).status_code == 422
    design["tension"] = 10.5
    line = client.post(ITEMS, json=payload).json()["items"][0]
    app.dependency_overrides[auth.current] = lambda: {"id": str(uid), "permission": "ADMIN"}
    try:
        assert client.delete(route).is_success
        with SessionLocal() as db:
            assert db.get(Product, first.product_id).specifications == {"other": "keep"}
    finally:
        del app.dependency_overrides[auth.current]
    assert client.get(CART).json()["items"][0]["issueCode"] == "DESIGN_UNAVAILABLE"
    app.dependency_overrides[auth.current] = lambda: {"id": str(uid), "permission": "ADMIN"}
    try:
        assert client.put(route, json=dict(fee=80000, minimum=9, maximum=11)).is_success
    finally:
        del app.dependency_overrides[auth.current]
    assert "10.5" in line["designSummary"] and line["unitPrice"] == 80500
    assert client.post(ITEMS, json=payload).status_code == 409
    url = "/api/v1/studio"
    body = {
        "key": str(uuid4()),
        "name": "Test",
        "phone": "0900000000",
        "address": "Địa chỉ",
        "items": [{"id": line["lineId"], "quantity": 1, "price": 1}],
    }
    assert client.post(url + "/checkout", json=body).status_code == 409
    body["items"][0]["price"] = 80500
    code = client.post(url + "/checkout", json=body).json()["id"]
    assert client.post(url + "/checkout", json=body).json()["id"] == code
    assert_studio_total(code, 80500)
    assert not client.get(CART).json()["items"]
    item = client.get(url + "/orders").json()[0]["items"][0]
    assert item["work"] == "CHO_CANG" and item["designSummary"] == line["designSummary"]
    from app.repositories.catalog import reserved_quantities

    with SessionLocal() as db:
        assert reserved_quantities(db, parts) == dict.fromkeys(parts, 1)
    assert client.get(url + "/queue").status_code == 403
    app.dependency_overrides[auth.current] = lambda: {
        "id": str(uid),
        "permission": "ADMIN",
    }
    try:
        path = url + "/orders/" + code
        assert client.get(url + "/queue?work=CHO_CANG").json()[0]["id"] == code
        assert client.patch(path + "?stage=DA_XAC_NHAN").is_success
        with SessionLocal() as db:
            assert db.get(ProductVariant, parts[0]).stock == 0
        work = url + "/queue/" + code + "/items/" + item["key"]
        for status in ("DANG_CANG", "HOAN_THANH"):
            assert client.patch(work + "?stage=" + status).is_success
        assert client.patch(path + "?stage=DA_HUY").is_success
        assert client.patch(path + "?stage=DA_HUY").status_code == 409
        with SessionLocal() as db:
            assert db.get(ProductVariant, parts[0]).stock == 1
    finally:
        del app.dependency_overrides[auth.current]
    design.pop("gripId")
    design.pop("gripColor")
    new = client.post(ITEMS, json=payload).json()["items"][0]
    body["key"] = str(uuid4())
    body["items"][0].update(id=new["lineId"], price=80300)
    code = client.post(url + "/checkout", json=body).json()["id"]
    item = client.get(url + "/orders").json()[0]["items"][0]
    path = url + "/orders/" + code
    assert client.patch(path + "?stage=THU_COD").status_code == 403
    app.dependency_overrides[auth.current] = lambda: {
        "id": str(uid),
        "permission": "ADMIN",
    }
    try:
        for status in ("DA_XAC_NHAN", "DANG_DONG_GOI"):
            assert client.patch(path + "?stage=" + status).is_success
        assert client.patch(path + "?stage=DANG_GIAO").status_code == 409
        for status in ("DANG_CANG", "HOAN_THANH"):
            assert client.patch(
                url + "/queue/" + code + "/items/" + item["key"] + "?stage=" + status
            ).is_success
        for status in ("DANG_GIAO", "DA_GIAO", "THU_COD"):
            assert client.patch(path + "?stage=" + status).is_success
    finally:
        del app.dependency_overrides[auth.current]
    assert client.patch(path + "?stage=HOAN_THANH").is_success

def test_bundle_services(buyer, variants):
    client, uid = buyer
    first, slug, parts = studio_parts(variants)
    defaults = "/api/v1/studio/defaults"
    route = "/api/v1/studio/settings/" + slug
    previous = client.get(defaults).json()
    rates = dict(fee=65000, gripFee=12000)
    assert client.put(defaults, json=rates).status_code == 403
    app.dependency_overrides[auth.current] = lambda: {"id": str(uid), "permission": "ADMIN"}
    try:
        assert client.put(defaults, json=rates).is_success
        assert client.put(route, json=dict(fee=0, minimum=9, maximum=11)).is_success
        for v in [first.id, *parts]:
            result = client.post(ITEMS, json=dict(variantId=v, quantity=1))
            assert result.is_success
        racket, string, grip = result.json()["items"]
        assert (racket["fee"], racket["gripFee"]) == (0, 12000)
        endpoint = ITEMS + "/" + str(racket["lineId"]) + "/service"
        both = dict(stringLineId=string["lineId"], gripLineId=grip["lineId"], tension=12)
        assert client.post(endpoint, json=both).status_code == 422
        assert len(client.get(CART).json()["items"]) == 3
        both["tension"] = 10
        merged = client.post(endpoint, json=both).json()["items"]
        assert len(merged) == 1 and merged[0]["unitPrice"] == 12500
        assert client.delete(ITEMS + "/" + str(merged[0]["lineId"])).is_success
        add(client, first, 2)
        racket, grip = client.post(ITEMS, json=dict(variantId=parts[1], quantity=1)).json()["items"]
        endpoint = ITEMS + "/" + str(racket["lineId"]) + "/service"
        plain, line = client.post(endpoint, json=dict(gripLineId=grip["lineId"])).json()["items"]
        assert plain["quantity"] == 1 and line["fee"] is None and line["unitPrice"] == 12300
        body = dict(key=str(uuid4()), name="Test", phone="0900000000", address="Test",
                    items=[dict(id=line["lineId"], quantity=1, price=12300)])
        admin = app.dependency_overrides.pop(auth.current)
        try:
            assert client.post("/api/v1/studio/checkout", json=body).is_success
        finally:
            app.dependency_overrides[auth.current] = admin
        assert client.put(defaults, json=dict(fee=1, gripFee=0)).is_success
        item = client.get("/api/v1/studio/orders").json()[0]["items"][0]
        assert item["fee"] is None and item["gripFee"] == 12000 and item["unitPrice"] == 12300
    finally:
        client.put(defaults, json=previous)
        del app.dependency_overrides[auth.current]
