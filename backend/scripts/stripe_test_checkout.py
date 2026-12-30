"""Create one fictitious Stripe test Checkout; never uses the shop database."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import stripe

from app.services.stripe_sandbox import StripeTestSettings, StripeTestConfigurationError, StripeTestEventError, create_test_checkout


def main():
    try:
        url = create_test_checkout(StripeTestSettings())
    except (StripeTestConfigurationError, StripeTestEventError, stripe.error.StripeError, OSError):
        print("Khong tao duoc phien kiem thu. Kiem tra cau hinh Stripe test va ket noi.")
        return 1
    print("Mo dia chi Checkout kiem thu sau trong trinh duyet:")
    print(url)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
