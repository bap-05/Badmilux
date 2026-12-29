"""Create a disposable buyer in compose.cart-local.yml only."""

import secrets

from sqlalchemy import insert, select

from app.api.v1.endpoints.auth import create_customer, passwords
from app.db.session import SessionLocal, engine
from app.models.shop import roles


def main():
    url = engine.url
    if (url.host, url.database, url.username) != ("cart-mysql", "badmilux_cart_test", "cart_test"):
        raise SystemExit("Run only inside the local cart API service.")
    email = f"cart-{secrets.token_hex(4)}@example.com"
    password = secrets.token_urlsafe(16)
    with SessionLocal.begin() as db:
        if not db.scalar(select(roles.c.id).where(roles.c.ten_vai_tro == "KHACH")):
            db.execute(insert(roles).values(ten_vai_tro="KHACH"))
        create_customer(db, email, "Khách thử giỏ", passwords.hash(password))
    print(f"Email: {email}\nPassword: {password}")


if __name__ == "__main__":
    main()
