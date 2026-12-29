import secrets
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select, update
from sqlalchemy.orm import Session

from app.api.v1.endpoints import auth
from app.db.session import engine
from app.dependencies.database import get_db
from app.main import app
from app.models.catalog import Brand, Category, ProductImage
from app.models.shop import order_items, orders, reservations

base = "/api/v1/admin/products"


@pytest.fixture
def workspace(monkeypatch):
    if engine.url.host not in ("localhost", "127.0.0.1") or not engine.url.database.endswith("_test"):
        pytest.skip("Requires local *_test MySQL")
    monkeypatch.setattr(auth.cfg, "jwt_secret", secrets.token_hex(32))
    with engine.connect() as conn:
        tx = conn.begin()

        def database():
            with Session(conn, join_transaction_mode="create_savepoint") as session:
                yield session

        app.dependency_overrides[get_db] = database
        try:
            with Session(conn, join_transaction_mode="rollback_only") as db:
                app.dependency_overrides[auth.database] = lambda: db
                roles = {}
                for role in ("KHACH", "ADMIN"):
                    roles[role] = db.scalar(select(auth.roles.c.id).where(auth.roles.c.ten_vai_tro == role))
                    if not roles[role]:
                        roles[role] = db.execute(insert(auth.roles).values(ten_vai_tro=role)).lastrowid
                email = secrets.token_hex(6) + "@example.org"
                password = secrets.token_hex(18)
                uid = auth.create_customer(db, email, "Test", auth.passwords.hash(password))
                brand = Brand(name="Test Brand")
                category = Category(name="Test Category", slug="test-admin-products")
                db.add_all([brand, category])
                db.commit()
                body = dict(name="Vợt thử", slug="vot-thu", brand_id=brand.id, category_id=category.id)
                client = TestClient(app, headers={"Origin": auth.cfg.cors_origins[0]})
                assert client.get(base).status_code == 401
                for resource in ("categories", "brands"):
                    assert client.get("/api/v1/admin/" + resource).status_code == 401
                assert client.post("/api/v1/auth/login", json=dict(email=email, password=password)).is_success
                assert client.post(base, json=body).status_code == 403
                for resource in ("categories", "brands"):
                    assert client.post("/api/v1/admin/" + resource, json={"name": "Test"}).status_code == 403
                db.execute(update(auth.users).where(auth.users.c.id == uid).values(vai_tro_id=roles["ADMIN"]))
                db.commit()
                yield client, body
        finally:
            app.dependency_overrides.pop(auth.database)
            app.dependency_overrides.pop(get_db)
            tx.rollback()


def test_product_lifecycle(workspace):
    client, body = workspace
    assert client.post(base, headers={"Origin": "https://example.org"}, json=body).status_code == 403
    assert client.post(base, json=dict(body, name="  ")).status_code == 422
    assert client.post(base, json=dict(body, brand_id=9999999)).status_code == 422
    assert client.post(base, json=dict(body, status="active")).status_code == 422
    assert any(b["id"] == body["brand_id"] for b in client.get(base + "/options").json()["brands"])
    response = client.post(base, json=body)
    assert response.status_code == 201, response.text
    item = response.json()
    assert item["status"] == "hidden" and not item["variants"]
    path = f"{base}/{item['id']}"
    assert client.post(base, json=body).status_code == 409
    assert client.put(path, json=dict(body, status="draft", name="Đổi tên")).is_success
    assert client.get(path).json()["status"] == "draft"
    assert any(p["name"] == "Đổi tên" for p in client.get(base).json())
    assert client.delete(path).status_code == 204
    assert client.get(path).status_code == 404


def test_variants_publication_and_stock(workspace):
    client, body = workspace
    product = client.post(base, json=body).json()
    path = f"{base}/{product['id']}"
    sku = dict(sku="BL-TEST-4U", label="4U", price=100, original_price=120,
               images=["https://example.org/1.jpg", "https://example.org/2.jpg"])
    assert client.post(path + "/variants", json=dict(sku, price=130)).status_code == 422
    item = client.post(path + "/variants", json=sku).json()
    variant = item["variants"][0]
    variant_path = f"{path}/variants/{variant['id']}"
    assert client.post(path + "/variants", json=sku).status_code == 409
    assert client.put(variant_path, json=dict(sku, price=95)).is_success
    stock = dict(operation="Nhập hàng", quantity=3, expected_stock=0)
    result = client.post(variant_path + "/stock", json=stock).json()["variants"][0]
    assert result["stock"] == 3 and result["history"][0]["delta"] == 3
    assert client.post(variant_path + "/stock", json=stock).status_code == 409
    bad = dict(operation="Xuất thủ công", quantity=4, expected_stock=3)
    assert client.post(variant_path + "/stock", json=bad).status_code == 422
    public = "/api/v1/products/" + body["slug"]
    assert client.get(public).status_code == 404
    assert client.put(path, json=dict(body, cover_id=9999999)).status_code == 422
    publish = dict(body, status="active", cover_id=item["images"][1]["id"])
    assert client.put(path, json=publish).is_success
    visible = client.get(public).json()
    assert visible["images"][0] == sku["images"][1]
    assert visible["variants"][0]["price"] == 95
    assert client.delete(path).status_code == 409
    assert client.put(path, json=body).is_success
    assert client.get(public).status_code == 404
    assert client.post(variant_path + "/stock", json=dict(bad, quantity=3)).is_success
    assert client.delete(path).status_code == 409
    assert client.get(path).json()["variants"][0]["stock"] == 0


def test_shared_gallery_and_cover_ownership(workspace):
    client, body = workspace
    item = client.post(base, json=body).json()
    path = f"{base}/{item['id']}"
    sku = dict(sku="BL-TEST-GALLERY", label="4U", price=100, original_price=120)
    variant = client.post(path + "/variants", json=sku).json()["variants"][0]
    db = app.dependency_overrides[auth.database]()
    shared = ProductImage(product_id=item["id"], url="https://example.org/shared.jpg", position=0)
    db.add(shared)
    db.commit()
    selection = dict(body, cover_id=shared.id)
    other = dict(selection, slug="other")
    assert client.post(base, json=other).status_code == 422
    result = client.put(path, json=selection).json()
    covers = [i for i in result["images"] if i["cover"]]
    assert len(covers) == 1 and covers[0]["variant_id"] == variant["id"]
    assert covers[0]["url"] == shared.url
    updated = client.put(f"{path}/variants/{variant['id']}", json=sku)
    assert updated.is_success
    assert len(updated.json()["images"]) == 1


def test_held_stock_cannot_be_sold_or_removed(workspace):
    client, body = workspace
    product = client.post(base, json=body).json()
    path = f"{base}/{product['id']}"
    sku = dict(sku="BL-HOLD", label="4U", price=100, original_price=100)
    variant = client.post(path + "/variants", json=sku).json()["variants"][0]
    stock_path = f"{path}/variants/{variant['id']}/stock"
    assert client.post(stock_path, json=dict(
        operation="Nhập hàng", quantity=3, expected_stock=0,
    )).is_success
    db = app.dependency_overrides[auth.database]()
    order_id = db.execute(insert(orders).values(
        ma_don_hang=secrets.token_hex(8), khoa_xac_nhan=secrets.token_hex(16),
        ten_nguoi_nhan="Test", so_dien_thoai="0900000000", dia_chi_giao_hang="Test",
        email_nhan="test@example.org", tien_hang=200, tong_tien=200, trang_thai="CHO_XAC_NHAN",
    )).lastrowid
    line_id = db.execute(insert(order_items).values(
        don_hang_id=order_id, bien_the_id=variant["id"], ma_sku=variant["sku"],
        ten_san_pham=body["name"], mo_ta_bien_the={}, so_luong=2, don_gia=100,
    )).lastrowid
    db.execute(insert(reservations).values(
        chi_tiet_don_hang_id=line_id, so_luong=2, trang_thai="DANG_GIU",
        het_han_luc=auth.now() + timedelta(days=1),
    ))
    db.commit()
    assert client.put(path, json=dict(body, status="active")).status_code == 422
    for operation, qty in [("Xuất thủ công", 2), ("Kiểm kê", 1)]:
        rejected = client.post(stock_path, json=dict(
            operation=operation, quantity=qty, expected_stock=3,
        ))
        assert rejected.status_code == 422
    actual = client.get(path).json()["variants"][0]
    assert (actual["stock"], actual["held"], len(actual["history"])) == (3, 2, 1)


categories = "/api/v1/admin/categories"
brands = "/api/v1/admin/brands"


def test_category_tree_and_brand_visibility(workspace):
    client, body = workspace
    parent = {"name": "Đồ dùng thử"}
    root = client.post(categories, json=parent).json()
    assert root["slug"] == "do-dung-thu"
    root_path = f"{categories}/{root['id']}"
    child_data = dict(name="Con thử", parentId=root["id"], description="123")
    child = client.post(categories, json=child_data).json()
    child_path = f"{categories}/{child['id']}"
    assert child["parentId"] == root["id"]
    assert client.post(categories, json=child_data).status_code == 409
    assert client.post(categories, json=dict(name=" ")).status_code == 422
    assert client.put(root_path, json=dict(parent, parentId=child["id"])).status_code == 422
    assert client.put(child_path, json=dict(child_data, parentId=9999999)).status_code == 422
    assert client.delete(root_path).status_code == 409
    brand_body = dict(name="New Brand", logoUrl="https://example.org/logo.webp")
    brand = client.post(brands, json=brand_body).json()
    brand_path = f"{brands}/{brand['id']}"
    assert brand["logoUrl"] == brand_body["logoUrl"] and brand["productCount"] == 0
    assert client.post(brands, json=dict(name=" new brand ")).status_code == 409
    assert client.put(brand_path, json=dict(brand_body, logoUrl="javascript:x")).status_code == 422
    item = dict(body, category_id=child["id"], brand_id=brand["id"])
    path = f"{base}/{client.post(base, json=item).json()['id']}"
    sku = dict(sku="TEST-VIS", label="4U", price=100, original_price=100)
    variant = client.post(path + "/variants", json=sku).json()["variants"][0]
    assert client.post(f"{path}/variants/{variant['id']}/stock", json=dict(
        operation="Nhập hàng", quantity=5, expected_stock=0,
    )).is_success
    assert client.put(path, json=dict(item, status="active")).is_success
    assert client.delete(child_path).status_code == 409
    assert client.delete(brand_path).status_code == 409
    public = "/api/v1/products/" + item["slug"]
    assert client.get(public).status_code == 200
    products = "/api/v1/products"
    for name in (parent["name"], child["name"]):
        assert [p["id"] for p in client.get(products, params={"category": name}).json()] == [item["slug"]]
    assert client.get(products, params={"category": "Danh mục không tồn tại"}).json() == []
    assert client.put(root_path, json=dict(parent, active=False)).is_success
    assert client.get(public).status_code == 404
    assert client.get(products, params={"category": child["name"]}).json() == []
    assert not any(c["id"] == child["id"] for c in client.get("/api/v1/categories").json())
    assert child["name"] not in client.get("/api/v1/home").json()["categories"]
    assert child["name"] not in [c["name"] for c in client.get(base + "/options").json()["categories"]]
    assert client.post(base, json=dict(item, slug="other")).status_code == 422
    assert client.put(child_path, json=dict(child_data, active=False)).is_success
    assert client.put(root_path, json=parent).is_success
    assert client.get(public).status_code == 404
    assert client.put(child_path, json=dict(child_data, name="Con đổi tên")).is_success
    assert client.get(public).json()["category"] == "Con đổi tên"
    assert client.put(brand_path, json=dict(brand_body, active=False)).is_success
    assert client.get(public).status_code == 404
    assert brand["name"] not in [b["name"] for b in client.get("/api/v1/brands").json()]
    saved = client.put(brand_path, json=dict(name="Brand renamed", logoUrl=None)).json()
    assert saved["productCount"] == 1 and saved["logoUrl"] is None
    assert client.get(public).json()["brand"] == saved["name"]
    assert client.get(path).json()["variants"][0]["stock"] == 5


def test_remove_unused_classifications_and_upload(workspace, monkeypatch):
    client, body = workspace
    assert client.delete(f"{categories}/{body['category_id']}").status_code == 204
    assert client.delete(f"{brands}/{body['brand_id']}").status_code == 204
    assert client.delete(f"{brands}/{body['brand_id']}").status_code == 404
    logo = "https://example.org/logos/test.webp"
    monkeypatch.setattr("app.services.admin_catalog.upload_webp", lambda data, folder: logo)
    created = client.post(brands, json=dict(name="Logo", logoUrl="data:image/webp;base64,dGVzdA=="))
    assert created.status_code == 201
    assert any(b["logoUrl"] == logo for b in client.get(brands).json())
