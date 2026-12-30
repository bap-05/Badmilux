import asyncio
import re
from contextlib import suppress
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field, StringConstraints, model_validator
from sqlalchemy import func, select, update

from app.api.v1.endpoints.advice import build_advice
from app.api.v1.endpoints.auth import current, now, require, session_identity, throttle
from app.core.config import settings
from app.db.session import SessionLocal
from app.dependencies.database import get_db
from app.models.shop import conversations, messages, notifications, recipients, users
from app.schemas.advice import AdviceRequest, AdviceResponse, RacketProfile
from app.services import catalog, chat_intent, chat_media, racket_advice, shop_chat as chat

router = APIRouter()
customer = require("KHACH")
owner = require("ADMIN")
DETAIL_ACCEPTANCE = re.compile(
    r"(?:da )?(?:co(?: chu)?|da|vang|ok(?:e)?|dong y|duoc(?: chu)?|"
    r"xem (?:ky|giup minh|giup em)(?: voi)?)(?: (?:a|nha|nhe|voi|shop|ban)){0,3}"
)


class SendMessage(BaseModel):
    client_id: UUID
    text: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""
    image: Annotated[str, StringConstraints(max_length=1_400_000)] | None = None
    skus: list[Annotated[str, StringConstraints(min_length=1, max_length=80)]] = Field(default_factory=list, max_length=3)
    comparison: bool = False
    racket_profile: RacketProfile | None = None
    sticker: Literal[
        "hello", "thanks", "on_it", "great", "rally", "out",
        "received", "wait", "sent", "welcome_back", "nice_day", "see_you",
    ] | None = None

    @model_validator(mode="after")
    def nonempty(self):
        if not (self.text or self.image or self.skus or self.sticker):
            raise ValueError("Empty message")
        if self.sticker and (self.text or self.image or self.skus or self.comparison or self.racket_profile):
            raise ValueError("A sticker must be sent on its own")
        if self.comparison and (self.text or self.image or len(self.skus) != 2 or self.skus[0] == self.skus[1]):
            raise ValueError("A comparison requires two distinct SKUs")
        if self.racket_profile and (not self.text or self.image or self.skus or self.comparison):
            raise ValueError("A racket profile requires a text summary")
        return self


class HandoffRequest(BaseModel):
    message_id: int | None = None


class CompareRequest(BaseModel):
    skus: list[Annotated[str, StringConstraints(min_length=1, max_length=80)]] = Field(min_length=2, max_length=2)


class StaffAction(BaseModel):
    action: Literal["claim", "close"]


@router.post("/compare")
def compare(data: CompareRequest, db=Depends(get_db), user=Depends(customer)):
    if data.skus[0] == data.skus[1]:
        raise HTTPException(422, "Hãy chọn hai biến thể khác nhau.")
    throttle(("chat-compare", user["id"]), 25)
    return chat.catalog_cards(catalog.list_products(db), data.skus)


@router.get("/me")
def my_chat(before: Annotated[int | None, Query(gt=0)] = None, db=Depends(get_db), user=Depends(customer)):
    return chat.page(db, chat.customer_thread(db, int(user["id"])), before)


@router.post("/me/welcome")
def welcome(db=Depends(get_db), user=Depends(customer)):
    uid = int(user["id"])
    throttle(("chat-welcome", uid), 15)
    thread = chat.customer_thread(db, uid, create=True, lock=True)
    chat.welcome(db, thread)
    result = chat.page(db, thread)
    db.commit()
    return result


@router.get("/presence")
async def presence():
    return {"shop_online": bool(chat.online_staff)}


@router.post("/me/messages")
def customer_send(data: SendMessage, tasks: BackgroundTasks, db=Depends(get_db), user=Depends(customer)):
    uid = int(user["id"])
    throttle(("chat-send", uid), 30)
    # A dialog is reopened for AI when the customer starts a new turn after closing it.
    thread = chat.customer_thread(db, uid, create=True, lock=True)
    key = f"customer:{data.client_id}"
    existing = chat.by_client_id(db, thread, key)
    if existing is None:
        if thread.trang_thai == chat.CLOSED and not data.comparison:
            chat.change_status(db, thread, chat.AI, None)
        msg_id = store(db, thread, uid, "AI" if data.comparison else "KHACH", key, data)
    else:
        msg_id = existing.id
    audience = [uid]
    if thread.trang_thai == chat.WAITING:
        audience += chat.owner_ids(db)
    elif thread.trang_thai == chat.ACTIVE:
        audience.append(thread.admin_id)
    db.commit()
    if data.text or data.image:
        answer_customer(db, thread.id, uid, msg_id, data)
    tasks.add_task(chat.publish, audience)
    return {"id": msg_id}


def store(db, thread, uid, sender, key, data):
    if data.sticker:
        return chat.add_message(db, thread, sender, "", uid=uid, client_id=key, metadata={"sticker": data.sticker})
    cards = chat.catalog_cards(catalog.list_products(db), list(dict.fromkeys(data.skus))) if data.skus else []
    image = chat_media.upload(data.image, uid, data.client_id) if data.image else None
    if data.comparison:
        return chat.add_message(db, thread, sender, "So sánh hai lựa chọn", client_id=key,
                                metadata={"products": cards, "comparison": True})
    return chat.add_message(db, thread, sender, data.text, uid=uid, client_id=key, image=image,
                            metadata={"products": cards} if cards else None)


def accepted_detail_sku(db, thread_id, message_id, data):
    if data.image or data.racket_profile or data.skus or not DETAIL_ACCEPTANCE.fullmatch(racket_advice.words(data.text)):
        return None
    past = db.execute(select(messages.c.loai_nguoi_gui, messages.c.noi_dung, messages.c.du_lieu).where(
        messages.c.hoi_thoai_id == thread_id, messages.c.id < message_id,
    ).order_by(messages.c.id.desc()).limit(10))
    for turn in past:
        if turn.loai_nguoi_gui == "KHACH" and not turn.du_lieu and DETAIL_ACCEPTANCE.fullmatch(racket_advice.words(turn.noi_dung)):
            continue  # Allow a customer to repeat an affirmation that has not received a reply.
        if turn.loai_nguoi_gui != "AI":
            return None
        metadata = turn.du_lieu or {}
        if sku := metadata.get("offered_detail_sku"):
            return sku
        cards = metadata.get("products") or []
        if len(cards) == 1 and turn.noi_dung.endswith(racket_advice.PRODUCT_DETAIL_OFFER):
            return cards[0]["sku"]
        return None
    return None


def answer_customer(db, thread_id, uid, message_id, data):
    thread = chat.thread_access(db, thread_id, uid, False)
    ai_key = f"ai:{message_id}"
    alongside_shop = thread.trang_thai in {chat.WAITING, chat.ACTIVE}
    detected_intent = None
    if alongside_shop:
        if data.image:
            return
        if not data.racket_profile:
            if not racket_advice.catalog_question_allowed(data.text):
                return
            detected_intent = chat_intent.classify(data.text)
    if thread.trang_thai == chat.CLOSED or chat.by_client_id(db, thread, ai_key):
        return
    detail_sku = accepted_detail_sku(db, thread_id, message_id, data)
    turns = db.scalars(select(messages.c.du_lieu).where(
        messages.c.hoi_thoai_id == thread_id, messages.c.id <= message_id,
        messages.c.du_lieu.is_not(None),
    ).order_by(messages.c.id.desc()).limit(40)).all()
    previous = next((turn["products"] for turn in turns if turn.get("products")), [])
    db.rollback()
    try:
        if data.racket_profile:
            reply = racket_advice.find_rackets(data.racket_profile, catalog.list_products(db))
        elif detail_sku:
            reply = racket_advice.reply_with_product_details("Xem kỹ mẫu này", catalog.list_products(db), [detail_sku])
        elif alongside_shop:
            reply = racket_advice.reply_alongside_shop(
                data.text, catalog.list_products(db), [card["sku"] for card in previous],
                detected_intent=detected_intent,
            )
        else:
            reply = build_advice(AdviceRequest(
                question=data.text or "Cho mình hỏi giá sản phẩm trong ảnh.",
                image=data.image, previous_skus=[card["sku"] for card in previous],
            ), db)
    except HTTPException:
        if alongside_shop:
            reply = None
        else:
            reply = AdviceResponse(answer="Mình chưa tra cứu được lúc này. Bạn muốn nhắn trực tiếp với chủ shop không?",
                                   products=[], offer_handoff=True)
    db.rollback()
    if reply is None:
        return
    thread = chat.thread_access(db, thread_id, uid, False, lock=True)
    allowed_statuses = {chat.WAITING, chat.ACTIVE} if alongside_shop else {chat.AI}
    if thread.trang_thai not in allowed_statuses or chat.by_client_id(db, thread, ai_key):
        return
    if alongside_shop:
        if message_id <= (thread.an_den_tin_nhan_id or 0) or db.scalar(select(messages.c.id).where(
            messages.c.hoi_thoai_id == thread_id, messages.c.id > message_id,
            messages.c.loai_nguoi_gui == "ADMIN",
        ).limit(1)):
            return
    metadata = reply.model_dump(exclude={"answer", "mode"})
    metadata["context_message_id"] = message_id
    chat.add_message(db, thread, "AI", reply.answer, client_id=ai_key, metadata=metadata)
    db.commit()


@router.post("/me/handoff")
def handoff(data: HandoffRequest, tasks: BackgroundTasks, db=Depends(get_db), user=Depends(customer)):
    uid = int(user["id"])
    throttle(("chat-handoff", uid), 8)
    thread = chat.customer_thread(db, uid, create=True, lock=True)
    admins = chat.handoff(db, thread, data.message_id)
    db.commit()
    tasks.add_task(chat.publish, [uid, *admins])
    return {"id": thread.id}


@router.get("/inbox")
def inbox(db=Depends(get_db), user=Depends(owner)):
    uid = int(user["id"])
    visible = chat.visible_to_shop(conversations.c.an_den_tin_nhan_id)
    unread = select(func.count()).where(
        messages.c.hoi_thoai_id == conversations.c.id, messages.c.loai_nguoi_gui == "KHACH", messages.c.ngay_doc.is_(None),
        visible,
    ).correlate(conversations).scalar_subquery().label("unread")
    latest = select(func.max(messages.c.id)).where(
        messages.c.hoi_thoai_id == conversations.c.id, visible,
    ).correlate(conversations).scalar_subquery()
    last_message = messages.alias("last_message")
    rows = db.execute(select(conversations, users.c.ho_ten, users.c.anh_dai_dien, unread,
                             last_message.c.noi_dung, last_message.c.loai_nguoi_gui, last_message.c.ngay_gui,
                             last_message.c.du_lieu)
        .select_from(conversations.join(users, users.c.id == conversations.c.khach_hang_id)
                     .outerjoin(last_message, (last_message.c.hoi_thoai_id == conversations.c.id)
                                & (last_message.c.id == latest)))
        .where((conversations.c.admin_id == uid) | (conversations.c.admin_id.is_(None) & (conversations.c.trang_thai == chat.WAITING)))
        .where(conversations.c.an_den_tin_nhan_id.is_(None) | last_message.c.id.is_not(None))
        .order_by((conversations.c.trang_thai == chat.WAITING).desc(), conversations.c.ngay_cap_nhat.desc(), conversations.c.id.desc())
        .limit(100)).all()
    return [{
        "id": row.id, "name": row.ho_ten, "status": row.trang_thai, "unread": row.unread,
        "avatar": row.anh_dai_dien, "online": row.khach_hang_id in chat.listeners,
        "preview": row.noi_dung, "preview_sender": row.loai_nguoi_gui,
        "preview_sticker": (row.du_lieu or {}).get("sticker"),
        "preview_product": next((card["name"] for card in (row.du_lieu or {}).get("products", [])), None),
        "sent_at": row.ngay_gui.isoformat() + "Z" if row.ngay_gui else None,
    } for row in rows]


@router.get("/inbox/{thread_id}")
def inbox_thread(thread_id: int, before: Annotated[int | None, Query(gt=0)] = None, db=Depends(get_db), user=Depends(owner)):
    return chat.page(db, chat.thread_access(db, thread_id, int(user["id"]), True), before, staff=True)


@router.delete("/inbox/{thread_id}")
def remove_thread(thread_id: int, tasks: BackgroundTasks, db=Depends(get_db), user=Depends(owner)):
    uid = int(user["id"])
    thread = chat.thread_access(db, thread_id, uid, True, lock=True)
    latest = db.scalar(select(func.max(messages.c.id)).where(messages.c.hoi_thoai_id == thread.id))
    db.execute(update(conversations).where(conversations.c.id == thread.id).values(an_den_tin_nhan_id=latest or 0))
    href = f"/admin/hoi-thoai?id={thread.id}"
    notes = select(notifications.c.id).where(notifications.c.loai_thong_bao == "CHAT_HANDOFF",
        (notifications.c.duong_dan == href) | notifications.c.duong_dan.startswith(href + "&"))
    audience = [uid] if thread.admin_id else chat.owner_ids(db)
    db.execute(update(recipients).where(recipients.c.nguoi_dung_id.in_(audience),
        recipients.c.thong_bao_id.in_(notes), recipients.c.ngay_doc.is_(None)).values(ngay_doc=now()))
    db.commit()
    tasks.add_task(chat.publish, audience)
    return {"ok": True}


@router.delete("/inbox/{thread_id}/messages/{message_id}")
def remove_message(thread_id: int, message_id: int, tasks: BackgroundTasks, db=Depends(get_db), user=Depends(owner)):
    uid = int(user["id"])
    thread = chat.thread_access(db, thread_id, uid, True, lock=True)
    changed = db.execute(update(messages).where(
        messages.c.hoi_thoai_id == thread.id, messages.c.id == message_id,
        chat.visible_to_shop(thread.an_den_tin_nhan_id),
    ).values(an_voi_shop=True)).rowcount
    if not changed:
        raise HTTPException(404, "Không tìm thấy tin nhắn.")
    db.commit()
    tasks.add_task(chat.publish, [uid] if thread.admin_id else chat.owner_ids(db))
    return {"ok": True}


@router.patch("/inbox/{thread_id}")
def action(thread_id: int, data: StaffAction, tasks: BackgroundTasks, db=Depends(get_db), user=Depends(owner)):
    uid = int(user["id"])
    thread = chat.thread_access(db, thread_id, uid, True, lock=True)
    if data.action == "claim" and thread.trang_thai == chat.WAITING:
        chat.change_status(db, thread, chat.ACTIVE, uid)
    elif data.action == "close" and thread.trang_thai == chat.ACTIVE:
        chat.change_status(db, thread, chat.CLOSED, uid)
    else:
        raise HTTPException(409, "Hội thoại vừa đổi trạng thái. Hãy tải lại danh sách.")
    admins = chat.owner_ids(db) if data.action == "claim" else [uid]
    db.commit()
    tasks.add_task(chat.publish, [thread.khach_hang_id, *admins])
    return {"id": thread.id}


@router.post("/inbox/{thread_id}/messages")
def admin_send(thread_id: int, data: SendMessage, tasks: BackgroundTasks, db=Depends(get_db), user=Depends(owner)):
    if data.comparison or data.racket_profile:
        raise HTTPException(422, "Chức năng này dùng trong khung chat của khách.")
    uid = int(user["id"])
    throttle(("chat-send", uid), 30)
    thread = chat.thread_access(db, thread_id, uid, True, lock=True)
    key = f"admin:{data.client_id}"
    existing = chat.by_client_id(db, thread, key)
    if existing:
        return {"id": existing.id}
    audience = [uid]
    if thread.trang_thai in {chat.WAITING, chat.CLOSED}:
        chat.change_status(db, thread, chat.ACTIVE, uid)
        if thread.trang_thai == chat.WAITING:
            audience = chat.owner_ids(db)
    elif thread.trang_thai != chat.ACTIVE or thread.admin_id != uid:
        raise HTTPException(409, "Hội thoại vừa đổi trạng thái. Hãy tải lại danh sách.")
    msg_id = store(db, thread, uid, "ADMIN", key, data)
    db.commit()
    tasks.add_task(chat.publish, [thread.khach_hang_id, *audience])
    return {"id": msg_id}


@router.post("/threads/{thread_id}/read")
def read(thread_id: int, through: Annotated[int, Query(gt=0)], tasks: BackgroundTasks, db=Depends(get_db), user=Depends(current)):
    uid = int(user["id"])
    admin = user["permission"] == "ADMIN"
    thread = chat.thread_access(db, thread_id, uid, admin)
    criteria = [
        messages.c.hoi_thoai_id == thread_id, messages.c.id <= through, messages.c.ngay_doc.is_(None),
        messages.c.loai_nguoi_gui == ("KHACH" if admin else "ADMIN"),
    ]
    if admin:
        criteria.append(chat.visible_to_shop(thread.an_den_tin_nhan_id))
    changed = db.execute(update(messages).where(*criteria).values(ngay_doc=now())).rowcount
    db.commit()
    if changed:
        admins = [thread.admin_id] if thread.admin_id else chat.owner_ids(db)
        tasks.add_task(chat.publish, [thread.khach_hang_id, *admins])
    return {"ok": True}


@router.get("/notifications")
def chat_notifications(db=Depends(get_db), user=Depends(owner)):
    rows = db.execute(select(notifications.c.id, notifications.c.tieu_de, notifications.c.duong_dan, recipients.c.ngay_doc)
        .join(recipients).where(recipients.c.nguoi_dung_id == int(user["id"]), notifications.c.loai_thong_bao == "CHAT_HANDOFF")
        .order_by(recipients.c.ngay_doc.is_(None).desc(), notifications.c.id.desc()).limit(100)).all()
    return [{"id": row.id, "title": row.tieu_de, "href": row.duong_dan, "read": row.ngay_doc is not None} for row in rows]


@router.post("/notifications/read")
def read_notification(note_id: int | None = None, db=Depends(get_db), user=Depends(owner)):
    query = select(notifications.c.id).where(notifications.c.loai_thong_bao == "CHAT_HANDOFF")
    if note_id is not None:
        query = query.where(notifications.c.id == note_id)
    db.execute(update(recipients).where(recipients.c.nguoi_dung_id == int(user["id"]),
        recipients.c.ngay_doc.is_(None), recipients.c.thong_bao_id.in_(query)).values(ngay_doc=now()))
    db.commit()
    return {"ok": True}


@router.get("/messages/{message_id}/image")
def media(message_id: int, db=Depends(get_db), user=Depends(current)):
    row = db.execute(select(messages).where(messages.c.id == message_id)).first()
    if not (row and row.hinh_anh and isinstance(row.hinh_anh[0], dict)):
        raise HTTPException(404, "Không tìm thấy ảnh.")
    staff = user["permission"] == "ADMIN"
    thread = chat.thread_access(db, row.hoi_thoai_id, int(user["id"]), staff)
    if staff and (row.an_voi_shop or row.id <= (thread.an_den_tin_nhan_id or 0)):
        raise HTTPException(404, "Không tìm thấy ảnh.")
    return RedirectResponse(chat_media.download_url(row.hinh_anh[0]), headers={"Cache-Control": "private, no-store"})


def socket_user(websocket):
    with SessionLocal() as db:
        return session_identity(db, websocket.cookies.get("access", ""))


@router.websocket("/ws")
async def socket(websocket: WebSocket):
    if websocket.headers.get("origin") not in settings.cors_origins:
        await websocket.close(code=1008)
        return
    try:
        user = await run_in_threadpool(socket_user, websocket)
    except HTTPException:
        await websocket.close(code=1008)
        return
    uid = int(user["id"])
    await websocket.accept()
    event = asyncio.Event()
    chat.listeners.setdefault(uid, set()).add(event)
    if user["permission"] == "ADMIN":
        chat.online_staff.add(uid)
    receiver = asyncio.create_task(websocket.receive())
    try:
        await websocket.send_json({"type": "chat.changed"})
        while not receiver.done():
            change = asyncio.create_task(event.wait())
            try:
                ready, _ = await asyncio.wait({receiver, change}, timeout=20, return_when=asyncio.FIRST_COMPLETED)
            finally:
                change.cancel()
                with suppress(asyncio.CancelledError):
                    await change
            if receiver in ready:
                break
            if not ready:
                try:
                    await run_in_threadpool(socket_user, websocket)
                except HTTPException:
                    await websocket.close(code=1008)
                    break
                await websocket.send_json({"type": "ping"})
            else:
                event.clear()
                await websocket.send_json({"type": "chat.changed"})
    except (WebSocketDisconnect, RuntimeError, OSError):
        pass
    finally:
        receiver.cancel()
        with suppress(asyncio.CancelledError):
            await receiver
        chat.listeners[uid].discard(event)
        if not chat.listeners[uid]:
            del chat.listeners[uid]
            chat.online_staff.discard(uid)
