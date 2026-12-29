from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.repositories import cart, catalog
from app.schemas.cart import CartIssue, CartLine, CartResponse


def availability(on_sale: bool, stock: int, held: int, quantity: int) -> tuple[int, CartIssue | None]:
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
    images = cart.image_urls(session, {row.product_id for row in rows})
    items = []
    for row in rows:
        available, issue = availability(
            row.on_sale, row.stock, held.get(row.variant_id, 0), row.quantity,
        )
        image = images.get((row.product_id, row.variant_id)) or images.get((row.product_id, None))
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
                unit_price=row.price,
                line_total=row.price * row.quantity,
                can_checkout=issue is None,
                issue_code=issue,
            )
        )
    return CartResponse(
        items=items,
        total_quantity=sum(item.quantity for item in items),
        subtotal=sum(item.line_total for item in items if item.can_checkout),
    )


def check_quantity(session: Session, variant_id: int, quantity: int, line_id: int | None) -> None:
    variant = cart.variant_for_update(session, variant_id)
    if variant is None:
        raise HTTPException(404, "Không tìm thấy biến thể.")
    held = catalog.reserved_quantities(session, [variant_id], lock=True)
    available, issue = availability(variant.on_sale, variant.stock, held.get(variant_id, 0), quantity)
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


def add_item(session: Session, owner_id: int, variant_id: int, quantity: int) -> CartResponse:
    cart_id = cart.get_or_create_cart_for_update(session, owner_id)
    line = cart.line_for_variant(session, cart_id, variant_id)
    target = quantity + (line.so_luong if line else 0)
    check_quantity(session, variant_id, target, line.id if line else None)
    if line:
        cart.set_quantity(session, cart_id, line.id, target)
    else:
        cart.add_line(session, cart_id, variant_id, target)
    session.commit()
    return get_cart(session, owner_id)


def change_item(
    session: Session, owner_id: int, line_id: int, quantity: int | None,
) -> CartResponse:
    line = cart.owned_line_for_update(session, owner_id, line_id)
    if line is None:
        raise HTTPException(404, "Không tìm thấy sản phẩm trong giỏ.")
    cart_id = line.gio_hang_id
    if quantity is None:
        cart.delete_line(session, cart_id, line_id)
    else:
        check_quantity(session, line.bien_the_id, quantity, line_id)
        cart.set_quantity(session, cart_id, line_id, quantity)
    cart.touch(session, cart_id)
    session.commit()
    return get_cart(session, owner_id)
