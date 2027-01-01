"""Exercise chat with real sessions on the disposable MySQL database."""
from os import getenv
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, insert, select, update
from starlette.websockets import WebSocketDisconnect

from app.api.v1.endpoints import auth
from app.db.session import SessionLocal, engine
from app.main import app
from app.models.shop import messages, notifications, roles, users
from app.services import chat_media

pytestmark = pytest.mark.skipif(
    getenv("BADMILUX_CART_TEST") != "1" or engine.url.host != "127.0.0.1"
    or engine.url.database != "badmilux_cart_test",
    reason="Requires disposable compose.cart-test.yml MySQL",
)
ROOT = "/api/v1/chat"
ADMIN_NOTIFICATIONS = "/api/v1/admin/notifications"
ORIGIN = "http://localhost:5173"


def chat_client():
    return TestClient(app, headers={"Origin": ORIGIN}, client=(f"chat-{uuid4().hex}.test", 50000))


def session(client, role="KHACH"):
    email = f"{uuid4().hex}@example.com"
    password = uuid4().hex
    with SessionLocal.begin() as db:
        role_id = db.scalar(select(roles.c.id).where(roles.c.ten_vai_tro == role))
        if role_id is None:
            role_id = db.execute(insert(roles).values(ten_vai_tro=role)).lastrowid
        db.execute(insert(users).values(ho_ten="Chat Test", email=email, vai_tro_id=role_id,
                  email_da_xac_minh=True, mat_khau_bam=auth.passwords.hash(password)))
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    headers = {"Cookie": f'access={client.cookies["access"]}'}
    client.cookies.clear()
    return headers


def message(text="", **extra):
    return {"client_id": str(uuid4()), "text": text, **extra}


def test_handoff_notifications_are_independent_for_two_admins():
    with chat_client() as client:
        buyer = session(client)
        first = session(client, "ADMIN")
        second = session(client, "ADMIN")
        thread_id = client.post(ROOT + "/me/handoff", headers=buyer, json={}).json()["id"]
        href = f"/admin/hoi-thoai?id={thread_id}"
        first_note = next(n for n in client.get(ADMIN_NOTIFICATIONS, headers=first).json() if n["to"] == href)
        second_note = next(n for n in client.get(ADMIN_NOTIFICATIONS, headers=second).json() if n["to"] == href)
        assert first_note["id"] == second_note["id"]
        assert not first_note["read"] and not second_note["read"]
        assert client.delete(f"{ROOT}/inbox/{thread_id}", headers=first).status_code == 200
        first_note = next(n for n in client.get(ADMIN_NOTIFICATIONS, headers=first).json() if n["id"] == first_note["id"])
        second_note = next(n for n in client.get(ADMIN_NOTIFICATIONS, headers=second).json() if n["id"] == second_note["id"])
        assert first_note["read"] and not second_note["read"]
        assert client.patch(f"{ADMIN_NOTIFICATIONS}/{second_note['id']}/read", headers=second).status_code == 204
        assert next(n for n in client.get(ADMIN_NOTIFICATIONS, headers=second).json() if n["id"] == second_note["id"])["read"]


def test_only_one_admin_can_claim_and_reply():
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    with chat_client() as buyer_client, chat_client() as a, chat_client() as b:
        buyer = session(buyer_client)
        admins = [(a, session(a, "ADMIN")), (b, session(b, "ADMIN"))]
        thread = buyer_client.post(ROOT + "/me/handoff", headers=buyer, json={}).json()["id"]
        path = f"{ROOT}/inbox/{thread}"
        start = Barrier(2)

        def claim(admin):
            client, headers = admin
            start.wait(timeout=10)
            return client.patch(path, headers=headers, json={"action": "claim"}).status_code

        with ThreadPoolExecutor(2) as pool:
            statuses = list(pool.map(claim, admins))
        assert sorted(statuses) == [200, 404]
        for (client, headers), expected in zip(admins, statuses):
            assert client.get(path, headers=headers).status_code == expected
            assert client.post(path + "/messages", headers=headers, json=message("Xin chào")).status_code == expected


def test_handoff_preserves_bot_history_and_reaches_shop_over_websocket():
    with chat_client() as client:
        buyer, owner, outsider = session(client), session(client, "ADMIN"), session(client)
        request = message("Thời tiết hôm nay thế nào?")
        posted = client.post(ROOT + "/me/messages", headers=buyer, json=request)
        assert posted.status_code == 200
        assert client.post(ROOT + "/me/messages", headers=buyer, json=request).json() == posted.json()
        original = client.get(ROOT + "/me", headers=buyer).json()
        assert [m["sender"] for m in original["messages"]] == ["KHACH", "AI"]
        offer = original["messages"][-1]
        assert offer["offer_handoff"] and offer["context_message_id"] == posted.json()["id"]
        assert not client.get(ROOT + "/inbox", headers=owner).json()

        with client.websocket_connect(ROOT + "/ws", headers=owner) as shop_socket:
            assert shop_socket.receive_json()["type"] == "chat.changed"
            transfer = client.post(ROOT + "/me/handoff", headers=buyer, json={"message_id": offer["id"]})
            assert transfer.status_code == 200
            thread_id = transfer.json()["id"]
            assert thread_id == original["id"]
            assert shop_socket.receive_json()["type"] == "chat.changed"
            assert client.post(ROOT + "/me/handoff", headers=buyer, json={}).status_code == 200
            notes = client.get(ROOT + "/notifications", headers=owner).json()
            assert len(notes) == 1 and f"id={thread_id}&message={posted.json()['id']}" in notes[0]["href"]
            admin_notes = client.get(ADMIN_NOTIFICATIONS, headers=owner).json()
            handoff = [note for note in admin_notes if note["to"] == notes[0]["href"]]
            assert len(handoff) == 1
            assert handoff[0]["id"] == str(notes[0]["id"]) and not handoff[0]["read"]
            with SessionLocal() as db:
                assert db.scalar(select(func.count()).select_from(notifications).where(notifications.c.duong_dan == notes[0]["href"])) == 1
            inbox = f"{ROOT}/inbox/{thread_id}"
            assert client.get(inbox, headers=outsider).status_code == 403
            staff_thread = client.get(inbox, headers=owner).json()
            assert staff_thread["status"] == "CHO_NHAN_VIEN"
            assert staff_thread["messages"][0]["text"] == request["text"]
            assert client.patch(inbox, headers=owner, json={"action":"claim"}).status_code == 200

            with client.websocket_connect(ROOT + "/ws", headers=buyer) as customer_socket:
                assert customer_socket.receive_json()["type"] == "chat.changed"
                reply = client.post(inbox + "/messages", headers=owner, json=message("Shop đang hỗ trợ bạn."))
                assert reply.status_code == 200
                assert customer_socket.receive_json()["type"] == "chat.changed"
                shown = client.get(ROOT + "/me", headers=buyer).json()
                assert shown["messages"][-1]["text"] == "Shop đang hỗ trợ bạn."
                assert client.post(f"{ROOT}/threads/{thread_id}/read?through={reply.json()['id']}", headers=buyer).status_code == 200
                assert client.get(inbox, headers=owner).json()["messages"][-1]["read"]
                assert client.post(ROOT + "/me/messages", headers=buyer, json=message("Đơn hàng của mình tới đâu rồi?")).status_code == 200
                assert client.get(inbox, headers=owner).json()["messages"][-1]["sender"] == "KHACH"

        assert client.patch(f"{ADMIN_NOTIFICATIONS}/{notes[0]['id']}/read", headers=owner).status_code == 204
        assert client.get(ROOT + "/notifications", headers=owner).json()[0]["read"]
        assert client.patch(inbox, headers=owner, json={"action":"close"}).status_code == 200
        assert client.get(ROOT + "/me", headers=buyer).json()["status"] == "DA_DONG"
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(ROOT + "/ws", headers={**buyer, "Origin": "https://other.invalid"}):
                pytest.fail("Unexpected WebSocket access")


def test_share_compare_and_protected_media(monkeypatch):
    attachment = {"public_id": "badmilux/chat/test", "format": "png"}
    monkeypatch.setattr(chat_media, "upload", lambda *args: attachment)
    monkeypatch.setattr(chat_media, "download_url", lambda asset: "https://example.test/image" if asset == attachment else "")
    with chat_client() as client:
        buyer, outsider, owner = session(client), session(client), session(client, "ADMIN")
        request = message(skus=["HONOR-S6-5U-G5"], image="data:image/png;base64,iVBORw0KGgo=")
        posted = client.post(ROOT + "/me/messages", headers=buyer, json=request)
        assert posted.status_code == 200
        original = client.get(ROOT + "/me", headers=buyer).json()
        first = original["messages"][0]
        assert first["image"] and first["products"][0]["sku"] == "HONOR-S6-5U-G5"
        link = f"{ROOT}/messages/{first['id']}/image"
        assert client.get(link, headers=buyer, follow_redirects=False).headers["location"] == "https://example.test/image"
        assert client.get(link, headers=outsider, follow_redirects=False).status_code == 404
        assert client.get(link, headers=owner, follow_redirects=False).status_code == 404
        assert client.post(ROOT + "/me/handoff", headers=buyer, json={}).status_code == 200
        assert client.get(link, headers=owner, follow_redirects=False).status_code == 307
        compare = client.post(ROOT + "/compare", headers=buyer, json={"skus":["HONOR-S6-5U-G5", "ARCSABER-7-4U-G5"]})
        assert compare.status_code == 200 and len(compare.json()) == 2
        comparison = message(skus=["HONOR-S6-5U-G5", "ARCSABER-7-4U-G5"], comparison=True)
        answer = client.post(ROOT + "/me/messages", headers=buyer, json=comparison)
        assert answer.status_code == 200
        assert client.post(ROOT + "/me/messages", headers=buyer, json=comparison).json() == answer.json()
        thread = client.get(ROOT + "/me", headers=buyer).json()
        matches = [item for item in thread["messages"] if item["comparison"]]
        assert len(matches) == 1 and matches[0]["sender"] == "AI"
        assert [item["sku"] for item in matches[0]["products"]] == comparison["skus"]
        staff_thread = client.get(f"{ROOT}/inbox/{thread['id']}", headers=owner).json()
        assert staff_thread["messages"][-1] == matches[0]


def test_welcome_presence_and_shop_only_removal():
    with chat_client() as client:
        buyer, owner, other_owner = session(client), session(client, "ADMIN"), session(client, "ADMIN")
        assert client.get(ROOT + "/presence").json() == {"shop_online": False}
        with client.websocket_connect(ROOT + "/ws", headers=owner) as staff_socket:
            assert staff_socket.receive_json()["type"] == "chat.changed"
            assert client.get(ROOT + "/presence").json() == {"shop_online": True}
        assert client.get(ROOT + "/presence").json() == {"shop_online": False}

        welcome = client.post(ROOT + "/me/welcome", headers=buyer)
        assert welcome.status_code == 200
        intro = welcome.json()
        assert [item["sender"] for item in intro["messages"]] == ["AI", "AI"]
        assert intro["messages"][-1]["welcome"]
        assert client.post(ROOT + "/me/welcome", headers=buyer).json() == intro
        def inbox_entry():
            rows = client.get(ROOT + "/inbox", headers=owner).json()
            return next((row for row in rows if row["id"] == intro["id"]), None)

        assert inbox_entry() is None

        with client.websocket_connect(ROOT + "/ws", headers=buyer) as buyer_socket:
            assert buyer_socket.receive_json()["type"] == "chat.changed"
            assert client.post(ROOT + "/me/handoff", headers=buyer, json={}).status_code == 200
            assert inbox_entry()["online"]
        assert not inbox_entry()["online"]

        inbox = f"{ROOT}/inbox/{intro['id']}"
        reply = client.post(inbox + "/messages", headers=owner, json=message("Bạn cần shop giúp gì?"))
        assert reply.status_code == 200
        reply_id = reply.json()["id"]
        assert inbox_entry()["preview"] == "Bạn cần shop giúp gì?"
        delete_url = inbox + f"/messages/{reply_id}"
        assert client.delete(delete_url, headers=buyer).status_code == 403
        assert client.delete(delete_url, headers=other_owner).status_code == 404
        assert client.delete(delete_url, headers=owner).status_code == 200
        assert all(item["id"] != reply_id for item in client.get(inbox, headers=owner).json()["messages"])
        assert client.get(ROOT + "/me", headers=buyer).json()["messages"][-1]["id"] == reply_id

        assert client.delete(inbox, headers=owner).status_code == 200
        assert inbox_entry() is None
        assert not client.get(inbox, headers=owner).json()["messages"]
        followup = client.post(ROOT + "/me/messages", headers=buyer, json=message("Shop kiểm tra giúp đơn hàng."))
        assert followup.status_code == 200
        assert inbox_entry()["unread"] == 1
        assert [item["id"] for item in client.get(inbox, headers=owner).json()["messages"]] == [followup.json()["id"]]
        assert client.get(ROOT + "/me", headers=buyer).json()["messages"][-2]["id"] == reply_id


def test_racket_finder_displays_live_matches_and_saves_signed_in_results():
    profile = {
        "level": "beginner", "style": "defense", "wrist": "assisted",
        "game": "doubles", "price": "under_1500",
    }
    with chat_client() as client:
        guest = client.post("/api/v1/advice/rackets/find", json=profile)
        assert guest.status_code == 200
        suggestions = guest.json()["products"]
        assert 1 <= len(suggestions) <= 3
        assert len({item["slug"] for item in suggestions}) == len(suggestions)
        assert all(item["stock"] > 0 and item["price"] < 1_500_000 for item in suggestions)
        assert client.post("/api/v1/advice/rackets/find", json={**profile, "price": "anything"}).status_code == 422

        buyer = session(client)
        request = message("Tìm vợt phù hợp với mình", racket_profile=profile)
        posted = client.post(ROOT + "/me/messages", headers=buyer, json=request)
        assert posted.status_code == 200
        assert client.post(ROOT + "/me/messages", headers=buyer, json=request).json() == posted.json()
        history = client.get(ROOT + "/me", headers=buyer).json()["messages"]
        assert [item["sender"] for item in history] == ["KHACH", "AI"]
        assert history[-1]["products"] == suggestions
        assert client.post(ROOT + "/me/handoff", headers=buyer, json={}).status_code == 200
        assert client.post(ROOT + "/me/messages", headers=buyer, json={**request, "client_id": str(uuid4())}).status_code == 200
        thread = client.get(ROOT + "/me", headers=buyer).json()
        assert thread["status"] == "CHO_NHAN_VIEN"
        assert thread["messages"][-1]["products"] == suggestions


@pytest.mark.parametrize("stock_question", ["Chủ shop ơi, sản phẩm này còn bán ko?", "Cây đó còn dư mấy chiếc?"])
def test_shop_and_assistant_can_reply_in_the_same_conversation(monkeypatch, stock_question):
    from app.services import racket_advice

    def unexpected(*args, **kwargs):
        pytest.fail("Conversations handed to the shop should only use verified catalog data")

    monkeypatch.setattr(racket_advice, "generate", unexpected)
    with chat_client() as client:
        buyer, owner = session(client), session(client, "ADMIN")
        thread_id = client.post(ROOT + "/me/handoff", headers=buyer, json={}).json()["id"]
        inbox = f"{ROOT}/inbox/{thread_id}"
        client.post(ROOT + "/me/messages", headers=buyer, json=message(skus=["BW-26-STD"]))
        stock_request = message(stock_question)
        with client.websocket_connect(ROOT + "/ws", headers=owner) as shop_socket:
            assert shop_socket.receive_json()["type"] == "chat.changed"
            posted = client.post(ROOT + "/me/messages", headers=buyer, json=stock_request)
            assert posted.status_code == 200
            assert shop_socket.receive_json()["type"] == "chat.changed"
            waiting = client.get(inbox, headers=owner).json()
            assert waiting["status"] == "CHO_NHAN_VIEN"
            auto_reply = waiting["messages"][-1]
            assert auto_reply["sender"] == "AI" and auto_reply["context_message_id"] == posted.json()["id"]
            assert auto_reply["products"][0]["sku"] == "BW-26-STD" and "còn" in auto_reply["text"]
            assert client.post(ROOT + "/me/messages", headers=buyer, json=stock_request).json() == posted.json()
            assert client.get(inbox, headers=owner).json()["messages"] == waiting["messages"]

        assert client.post(inbox + "/messages", headers=owner, json=message("Shop đã nhận được tin.")).status_code == 200
        question = client.post(ROOT + "/me/messages", headers=buyer, json=message("tôi muốn xem kỹ mẫu này"))
        assert question.status_code == 200
        active = client.get(ROOT + "/me", headers=buyer).json()
        assert active["status"] == "NHAN_VIEN_DANG_XU_LY"
        assert active["messages"][-1]["links"][0]["href"] == "/san-pham/bw-26"
        assert active["messages"][-1]["sender"] == "AI"
        price = client.post(ROOT + "/me/messages", headers=buyer, json=message("Giá Thruster Ryuga III CQ?"))
        assert price.status_code == 200
        answer = client.get(inbox, headers=owner).json()["messages"][-1]
        assert [card["sku"] for card in answer["products"]] == ["BW-26-STD"]
        assert "2.500.000 đ" in answer["text"]

        for text in (
            "Mẫu Thruster Ryuga III CQ giá bao nhiêu và chính sách bảo hành thế nào?",
            "Giữ giúp mình mẫu này nha.",
            "Đơn hàng của mình tới đâu rồi?",
            "Cảm ơn shop nha.",
            "Dự báo thời tiết hôm nay thế nào?",
        ):
            response = client.post(ROOT + "/me/messages", headers=buyer, json=message(text))
            assert response.status_code == 200
            last = client.get(inbox, headers=owner).json()["messages"][-1]
            assert last["sender"] == "KHACH" and last["id"] == response.json()["id"]
        assert client.get(inbox, headers=owner).json()["status"] == "NHAN_VIEN_DANG_XU_LY"


def test_staff_product_cards_and_stickers_round_trip():
    with chat_client() as client:
        buyer, owner = session(client), session(client, "ADMIN")
        transfer = client.post(ROOT + "/me/handoff", headers=buyer, json={})
        inbox = f"{ROOT}/inbox/{transfer.json()['id']}"
        assert client.post(inbox + "/messages", headers=owner, json=message(sticker="arbitrary")).status_code == 422
        assert client.post(inbox + "/messages", headers=owner, json=message("Mời bạn xem", sticker="hello")).status_code == 422

        sticker = message(sticker="hello")
        reply = client.post(inbox + "/messages", headers=owner, json=sticker)
        assert reply.status_code == 200
        assert client.post(inbox + "/messages", headers=owner, json=sticker).json() == reply.json()
        shared = client.post(inbox + "/messages", headers=owner, json=message(skus=["BW-26-STD"]))
        assert shared.status_code == 200
        assert client.post(ROOT + "/me/messages", headers=buyer, json=message(sticker="received")).status_code == 200

        history = client.get(ROOT + "/me", headers=buyer).json()["messages"]
        assert [item["sticker"] for item in history[-3:]] == ["hello", None, "received"]
        assert history[-3]["id"] == reply.json()["id"] and not history[-3]["image"]
        card = history[-2]["products"][0]
        assert card["sku"] == "BW-26-STD" and card["stock"] > 0 and card["price"] > 0 and card["image"]
        assert client.get(inbox, headers=owner).json()["messages"] == history


def test_product_details_follow_a_shared_card_and_persist_its_link():
    with chat_client() as client:
        buyer = session(client)
        assert client.post(ROOT + "/me/messages", headers=buyer, json=message(skus=["BW-26-STD"])).status_code == 200
        request = message("Bạn cho mình đọc thêm chi tiết về sản phẩm này với nhé")
        assert client.post(ROOT + "/me/messages", headers=buyer, json=request).status_code == 200
        reply = client.get(ROOT + "/me", headers=buyer).json()["messages"][-1]
        assert reply["sender"] == "AI" and "Thruster Ryuga III CQ" in reply["text"]
        assert reply["products"][0]["sku"] == "BW-26-STD"
        assert reply["links"] == [{"label": "Xem chi tiết Thruster Ryuga III CQ", "href": "/san-pham/bw-26"}]


@pytest.mark.parametrize("already_with_shop", [False, True])
def test_yes_to_details_offer_opens_the_offered_product(already_with_shop):
    with chat_client() as client:
        buyer = session(client)
        if already_with_shop:
            owner = session(client, "ADMIN")
            handoff = client.post(ROOT + "/me/handoff", headers=buyer, json={})
            inbox = f"{ROOT}/inbox/{handoff.json()['id']}"
            assert client.post(inbox + "/messages", headers=owner, json=message("Shop chào bạn")).status_code == 200
        assert client.post(ROOT + "/me/messages", headers=buyer, json=message("Honor")).status_code == 200
        offer = client.get(ROOT + "/me", headers=buyer).json()["messages"][-1]
        assert offer["text"].endswith("Bạn muốn mình xem kỹ mẫu này không?")
        if already_with_shop:
            with SessionLocal.begin() as db:
                metadata = db.scalar(select(messages.c.du_lieu).where(messages.c.id == offer["id"]))
                assert metadata.pop("offered_detail_sku") == "HONOR-S6-5U-G5"
                db.execute(update(messages).where(messages.c.id == offer["id"]).values(du_lieu=metadata))
        confirmation = message("Có ạ")
        sent = client.post(ROOT + "/me/messages", headers=buyer, json=confirmation)
        assert sent.status_code == 200
        assert client.post(ROOT + "/me/messages", headers=buyer, json=confirmation).json() == sent.json()
        history = client.get(ROOT + "/me", headers=buyer).json()["messages"]
        result = [item for item in history if item["context_message_id"] == sent.json()["id"]]
        assert len(result) == 1
        assert result[0]["products"][0]["sku"] == "HONOR-S6-5U-G5"
        assert result[0]["links"][0]["href"] == "/san-pham/honor-s6"
