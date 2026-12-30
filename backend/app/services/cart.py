from app.models.shop import cart_items
from app.repositories import cart, catalog
from app.schemas.cart import Bundle, CartIssue, CartLine, CartResponse, Design
from app.services import studio
from fastapi import HTTPException
from sqlalchemy import insert, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session


def availability(
    on_sale: bool, stock: int, held: int, quantity: int
) -> tuple[int, CartIssue | None]:
    if not on_sale:
        return 0, "NOT_FOR_SALE"
    available = max(stock - held, 0)
    if not available:
        return 0, "OUT_OF_STOCK"
    if quantity > available:
        return available, "INSUFFICIENT_STOCK"
    return available, None


def get_cart(session: Session, owner_id: int) -> CartResponse:
    rows = cart.list_lines(session, owner_id)
    if not rows:
        return CartResponse(items=[], total_quantity=0, subtotal=0)

    held = catalog.reserved_quantities(session, [row.variant_id for row in rows])
    ids = {
        i for row in rows for i in (row.bien_the_day_id, row.bien_the_quan_can_id) if i
    }
    parts, stocks = studio.stock(session, ids) if ids else ({}, {})
    prices = studio.defaults(session)
    images = cart.image_urls(session, {row.product_id for row in rows})
    items = []
    for row in rows:
        available, issue = availability(
            row.on_sale,
            row.stock,
            held.get(row.variant_id, 0),
            row.quantity,
        )
        description = None
        price = row.price
        specs = row.specifications
        configured = row.category == "Vợt cầu lông" and studio.configured(specs)
        fee, grip_fee = studio.rates(specs, prices) if configured else (None, None)
        if row.bien_the_day_id or row.bien_the_quan_can_id:
            string = parts.get(row.bien_the_day_id)
            grip = parts.get(row.bien_the_quan_can_id)
            available = min(
                available,
                stocks.get(row.bien_the_day_id, available),
                stocks.get(row.bien_the_quan_can_id, available),
            )
            if not issue:
                _, issue = availability(True, available, 0, row.quantity)
            try:
                studio.validate(row, string, grip, row)
            except HTTPException:
                issue = "DESIGN_UNAVAILABLE"
            price += sum(studio.fees(row, string, grip, prices).values())
            fee = fee if string else None
            grip_fee = grip_fee if grip else None
            description = studio.summary(row, string, grip)
        image = images.get((row.product_id, row.variant_id)) or images.get(
            (row.product_id, None)
        )
        items.append(
            CartLine(
                category=row.category,
                is_grip=studio.is_grip(row.name, row.category),
                minimum=specs["muc_cang_min_kg"] if configured else None,
                maximum=specs["muc_cang_max_kg"] if configured else None,
                fee=fee, grip_fee=grip_fee,
                line_id=row.line_id,
                variant_id=row.variant_id,
                sku=row.sku,
                label=row.label,
                slug=row.slug,
                name=row.name,
                image=image,
                quantity=row.quantity,
                available=available,
                design_summary=description,
                unit_price=price,
                line_total=price * row.quantity,
                can_checkout=issue is None,
                issue_code=issue,
            )
        )
    return CartResponse(
        items=items,
        total_quantity=sum(item.quantity for item in items),
        subtotal=sum(item.line_total for item in items if item.can_checkout),
    )


def check_quantity(
    session: Session, variant_id: int, quantity: int, line_id: int | None
) -> None:
    variant = cart.variant_for_update(session, variant_id)
    if variant is None:
        raise HTTPException(404, "Không tìm thấy biến thể.")
    held = catalog.reserved_quantities(session, [variant_id], lock=True)
    available, issue = availability(
        variant.on_sale, variant.stock, held.get(variant_id, 0), quantity
    )
    if issue:
        messages = {
            "NOT_FOR_SALE": "Sản phẩm không còn được bán",
            "OUT_OF_STOCK": "Hết hàng",
            "INSUFFICIENT_STOCK": f"Chỉ còn {available} sản phẩm. Vui lòng điều chỉnh số lượng.",
        }
        raise HTTPException(
            status_code=409,
            detail={
                "issueCode": issue,
                "message": messages[issue],
                "variantId": variant_id,
                "lineId": line_id,
                "available": available,
            },
        )


def add_item(
    session: Session,
    owner_id: int,
    variant_id: int,
    quantity: int,
    design: Design | None = None,
) -> CartResponse:
    for attempt in range(5):
        try:
            cart_id = cart.get_or_create_cart_for_update(session, owner_id)
            add_to_locked_cart(session, cart_id, variant_id, quantity, design)
            session.commit()
        except OperationalError as error:
            session.rollback()
            if error.orig.args[0] not in (1205, 1213):
                raise
            if attempt == 4:
                raise HTTPException(409, "Giỏ hàng đang được cập nhật. Vui lòng thử lại.") from error
        else:
            break
    return get_cart(session, owner_id)


def add_to_locked_cart(
    session: Session, cart_id: int, variant_id: int, quantity: int, design: Design | None,
) -> None:
    config = studio.configuration(design)
    if design and not (design.stringId or design.gripId):
        raise HTTPException(422, "Chọn dây hoặc quấn cán.")
    if design:
        line = session.execute(
            select(cart_items)
            .filter_by(gio_hang_id=cart_id, bien_the_id=variant_id, **config)
            .with_for_update()
        ).first()
    else:
        line = cart.line_for_variant(session, cart_id, variant_id)
    target = quantity + (line.so_luong if line else 0)
    check_quantity(session, variant_id, target, line.id if line else None)
    studio.check_parts(
        session,
        cart_id,
        variant_id,
        target,
        line.id if line else None,
        config or {"bien_the_day_id": None, "bien_the_quan_can_id": None},
    )
    if line:
        cart.set_quantity(session, cart_id, line.id, target)
    else:
        session.execute(
            insert(cart_items).values(
                gio_hang_id=cart_id, bien_the_id=variant_id, so_luong=target, **config
            )
        )


def bundle(session: Session, owner_id: int, line_id: int, body: Bundle):
    ids = [i for i in (line_id, body.stringLineId, body.gripLineId) if i]
    if len(ids) < 2 or len(set(ids)) != len(ids):
        raise HTTPException(422, "Chọn các dòng vợt và phụ kiện riêng biệt.")
    parts = {}
    # Keep the cart lock until the bundled line and all component changes commit.
    for i in ids:
        line = cart.owned_line_for_update(session, owner_id, i)
        if not line or line.bien_the_day_id or line.bien_the_quan_can_id:
            raise HTTPException(409, "Giỏ hàng đã đổi. Hãy chọn lại sản phẩm.")
        parts[i] = cart.variant_for_update(session, line.bien_the_id)
        if line.so_luong > 1:
            cart.set_quantity(session, line.gio_hang_id, i, line.so_luong - 1)
        else:
            cart.delete_line(session, line.gio_hang_id, i)
    string = parts.get(body.stringLineId)
    grip = parts.get(body.gripLineId)
    design = Design(
        stringId=string.variant_id if string else None,
        gripId=grip.variant_id if grip else None,
        stringColor=(string.color or "Theo SKU") if string else None,
        gripColor=(grip.color or "Theo SKU") if grip else None,
        tension=body.tension, note=body.note,
    )
    cart_id = cart.get_or_create_cart_for_update(session, owner_id)
    add_to_locked_cart(session, cart_id, parts[line_id].variant_id, 1, design)
    session.commit()
    return get_cart(session, owner_id)


def change_item(
    session: Session,
    owner_id: int,
    line_id: int,
    quantity: int | None,
) -> CartResponse:
    line = cart.owned_line_for_update(session, owner_id, line_id)
    if line is None:
        raise HTTPException(404, "Không tìm thấy sản phẩm trong giỏ.")
    cart_id = line.gio_hang_id
    if quantity is None:
        cart.delete_line(session, cart_id, line_id)
    else:
        check_quantity(session, line.bien_the_id, quantity, line_id)
        studio.check_parts(
            session,
            cart_id,
            line.bien_the_id,
            quantity,
            line_id,
            {
                k: line._mapping[k]
                for k in (
                    "bien_the_day_id",
                    "bien_the_quan_can_id",
                    "muc_cang_kg",
                    "mau_day",
                    "mau_quan_can",
                )
            },
        )
        cart.set_quantity(session, cart_id, line_id, quantity)
    cart.touch(session, cart_id)
    session.commit()
    return get_cart(session, owner_id)
