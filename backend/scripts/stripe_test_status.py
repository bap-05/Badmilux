"""Show isolated fictitious Stripe checkout statuses without secret values."""
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services.stripe_sandbox import STORE_PATH


def format_amount(amount: int, currency: str) -> str:
    if currency.lower() == "usd":
        dollars, cents = divmod(amount, 100)
        return f"{dollars}.{cents:02d} USD"
    return f"{amount} {currency.upper()}"


def main():
    if not STORE_PATH.exists():
        print("Chua co du lieu kiem thu.")
        return
    with sqlite3.connect(STORE_PATH) as db:
        rows = db.execute("SELECT session_id, amount, currency, status FROM test_payments ORDER BY rowid DESC LIMIT 10").fetchall()
    if not rows:
        print("Chua co giao dich kiem thu.")
    for session_id, amount, currency, status in rows:
        print(f"{session_id} | {format_amount(amount, currency)} | {status}")


if __name__ == "__main__":
    main()
