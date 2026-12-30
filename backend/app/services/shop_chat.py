import asyncio

from fastapi import HTTPException
from sqlalchemy import func, insert, or_, select, update

from app.api.v1.endpoints.auth import now
from app.models.shop import conversations, messages, notifications, recipients, roles, users
from app.services.racket_advice import suggestion_for

AI = "AI_DANG_HO_TRO"
WAITING = "CHO_NHAN_VIEN"
ACTIVE = "NHAN_VIEN_DANG_XU_LY"
CLOSED = "DA_DONG"
PAGE_SIZE = 60

# One Uvicorn process. Clients refresh through their authenticated REST routes.
listeners: dict[int, set[asyncio.Event]] = {}
online_staff: set[int] = set()


def visible_to_shop(cutoff):
    return messages.c.an_voi_shop.is_(False) & (messages.c.id > func.coalesce(cutoff, 0))


async def publish(ids):
    for user_id in set(ids):
        for event in listeners.get(user_id, ()):
            event.set()


def owner_ids(db):
    return list(db.scalars(select(users.c.id).join(roles).where(
        roles.c.ten_vai_tro == "ADMIN", users.c.trang_thai == "HOAT_DONG",
    )))


def customer_thread(db, uid, *, create=False, lock=False):
    # Serialize creation across tabs. The existing ERD permits multiple historical conversations.
    if create:
        db.execute(select(users.c.id).where(users.c.id == uid).with_for_update()).one()
    query = select(conversations).where(conversations.c.khach_hang_id == uid).order_by(conversations.c.id.desc()).limit(1)
    if lock:
        query = query.with_for_update()
    row = db.execute(query).first()
    if row is None and create:
        thread_id = db.execute(insert(conversations).values(khach_hang_id=uid, trang_thai=AI)).lastrowid
        row = db.execute(select(conversations).where(conversations.c.id == thread_id)).one()
    return row


def thread_access(db, thread_id, uid, admin, *, lock=False):
    allowed = (
        (conversations.c.trang_thai != AI) & or_(
            (conversations.c.trang_thai == WAITING) & conversations.c.admin_id.is_(None), conversations.c.admin_id == uid)
        if admin else conversations.c.khach_hang_id == uid
    )
    query = select(conversations).where(conversations.c.id == thread_id, allowed)
    thread = db.execute(query.with_for_update() if lock else query).first()
    if thread is None:
        raise HTTPException(404, "Không tìm thấy hội thoại.")
    return thread


def change_status(db, thread, status, admin_id):
    db.execute(update(conversations).where(conversations.c.id == thread.id).values(
        trang_thai=status, admin_id=admin_id, ngay_cap_nhat=now(),
    ))


def page(db, thread, before=None, *, staff=False):
    if thread is None:
        return None
    query = select(messages).where(messages.c.hoi_thoai_id == thread.id)
    if staff:
        query = query.where(visible_to_shop(thread.an_den_tin_nhan_id))
    if before is not None:
        query = query.where(messages.c.id < before)
    rows = db.execute(query.order_by(messages.c.id.desc()).limit(PAGE_SIZE + 1)).all()
    return {"id": thread.id, "status": thread.trang_thai, "has_more": len(rows) > PAGE_SIZE,
            "messages": [message_json(row) for row in reversed(rows[:PAGE_SIZE])]}


def welcome(db, thread):
    if not db.scalar(select(messages.c.id).where(messages.c.hoi_thoai_id == thread.id).limit(1)):
        add_message(db, thread, "AI", "Chào bạn, mình là trợ lý Badmilux! Mình có thể tư vấn đồ cầu lông, xem giá và kiểm tra hàng còn sẵn.",
                    client_id="welcome:hello")
        add_message(db, thread, "AI", "Bạn có thể chọn một câu hỏi gợi ý bên dưới. Cần hỗ trợ về đơn hàng hoặc muốn nói chuyện trực tiếp, cứ bấm Nhắn chủ shop nhé.",
                    client_id="welcome:help", metadata={"offer_handoff": True, "welcome": True})


def message_json(row):
    meta = row.du_lieu or {}
    return {
        "id": row.id, "sender": row.loai_nguoi_gui, "text": row.noi_dung,
        "sent_at": row.ngay_gui.isoformat() + "Z", "read": row.ngay_doc is not None,
        "image": bool(row.hinh_anh and isinstance(row.hinh_anh[0], dict)),
        "sticker": meta.get("sticker"),
        "products": meta.get("products", []), "links": meta.get("links", []),
        "comparison": meta.get("comparison", False),
        "offer_handoff": meta.get("offer_handoff", False),
        "handoff_confirmed": meta.get("handoff_confirmed", False),
        "welcome": meta.get("welcome", False),
        "context_message_id": meta.get("context_message_id"),
    }


def by_client_id(db, thread, client_id):
    return db.execute(select(messages).where(
        messages.c.hoi_thoai_id == thread.id, messages.c.ma_tin_client == client_id,
    )).first()


def add_message(db, thread, sender, text, *, uid=None, client_id=None, image=None, metadata=None):
    msg_id = db.execute(insert(messages).values(
        hoi_thoai_id=thread.id, loai_nguoi_gui=sender, nguoi_gui_id=uid, noi_dung=text,
        ma_tin_client=client_id, hinh_anh=[image] if image else None, du_lieu=metadata, ngay_gui=now(),
    )).lastrowid
    db.execute(update(conversations).where(conversations.c.id == thread.id).values(ngay_cap_nhat=now()))
    return msg_id


def handoff(db, thread, origin_message):
    if thread.trang_thai in {WAITING, ACTIVE}:
        return []
    context_id = None
    if origin_message:
        row = db.execute(select(messages).where(
            messages.c.id == origin_message, messages.c.hoi_thoai_id == thread.id,
            messages.c.loai_nguoi_gui == "AI",
        )).first()
        if row is None or not (row.du_lieu or {}).get("offer_handoff"):
            raise HTTPException(404, "Không tìm thấy lời mời chuyển tiếp.")
        context_id = row.du_lieu.get("context_message_id")
    if context_id is None:
        context_id = db.scalar(select(messages.c.id).where(
            messages.c.hoi_thoai_id == thread.id, messages.c.loai_nguoi_gui == "KHACH",
        ).order_by(messages.c.id.desc()).limit(1))
    admins = owner_ids(db)
    change_status(db, thread, WAITING, None)
    add_message(db, thread, "AI", "Mình đã chuyển cuộc trò chuyện cho shop. Trong lúc chờ, mình vẫn có thể tra giá, tồn kho và thông tin sản phẩm giúp bạn nhé.",
                metadata={"context_message_id": context_id, "handoff_confirmed": True})
    destination = f"/admin/hoi-thoai?id={thread.id}"
    if context_id:
        destination += f"&message={context_id}"
    note_id = db.execute(insert(notifications).values(
        tieu_de="Khách yêu cầu hỗ trợ", noi_dung="Một khách đang chờ shop phản hồi trong hội thoại.",
        loai_thong_bao="CHAT_HANDOFF", muc_do="INFO", duong_dan=destination,
    )).lastrowid
    if admins:
        db.execute(insert(recipients), [{"thong_bao_id": note_id, "nguoi_dung_id": uid} for uid in admins])
    return admins


def catalog_cards(products, skus):
    requested = set(skus)
    by_sku = {
        variant.sku: suggestion_for(product, variant).model_dump()
        for product in products for variant in product.variants if variant.sku in requested
    }
    if requested != by_sku.keys():
        raise HTTPException(422, "Có sản phẩm hiện không còn trong danh mục.")
    return [by_sku[sku] for sku in skus]
