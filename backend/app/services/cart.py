from app.models.shop import cart_items
from app.repositories import cart, catalog
from app.schemas.cart import CartIssue, CartLine, CartResponse, Design
from app.services import studio
from fastapi import HTTPException
from sqlalchemy import insert, select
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
        if row.bien_the_day_id:
            string = parts[row.bien_the_day_id]
            grip = parts.get(row.bien_the_quan_can_id)
            available = min(
                available,
                stocks[row.bien_the_day_id],
                stocks.get(row.bien_the_quan_can_id, available),
            )
            if not issue:
                _, issue = availability(True, available, 0, row.quantity)
            try:
                studio.validate(row, string, grip, row)
            except HTTPException:
                issue = "DESIGN_UNAVAILABLE"
            price += sum(studio.fees(row, string, grip).values())
            description = studio.summary(row, string, grip)
        image = images.get((row.product_id, row.variant_id)) or images.get(
            (row.product_id, None)
        )
        items.append(
            CartLine(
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
    cart_id = cart.get_or_create_cart_for_update(session, owner_id)
    config = studio.configuration(design)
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
