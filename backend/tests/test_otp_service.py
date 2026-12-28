from datetime import timedelta

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.services.otp import OtpCooldownError, issue_otp, verify_otp

SECRET = b"x" * 32


@pytest.fixture
def session():
    engine = create_engine("sqlite://")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE nguoi_dung (id INTEGER PRIMARY KEY)"))
        conn.execute(text("""CREATE TABLE ma_otp (
            id INTEGER PRIMARY KEY, nguoi_dung_id INTEGER NOT NULL,
            ma_otp_bam VARCHAR(255) NOT NULL, muc_dich VARCHAR(30) NOT NULL,
            het_han_luc DATETIME NOT NULL, da_su_dung_luc DATETIME,
            so_lan_thu INTEGER NOT NULL DEFAULT 0, ngay_tao DATETIME NOT NULL
        )"""))
        conn.execute(text("INSERT INTO nguoi_dung (id) VALUES (1)"))
    with Session(engine) as s:
        yield s
    engine.dispose()


@pytest.mark.parametrize("purpose", ["DANG_KY", "QUEN_MAT_KHAU"])
def test_issue_verify_and_replay(session, purpose):
    code = issue_otp(session, 1, purpose, SECRET)
    session.commit()
    assert len(code) == 6 and code.isascii() and code.isdigit()
    stored = session.execute(text("SELECT ma_otp_bam FROM ma_otp")).scalar_one()
    assert code not in stored
    assert verify_otp(session, 1, purpose, code, SECRET)
    session.commit()
    assert not verify_otp(session, 1, purpose, code, SECRET)


def test_wrong_attempts_lock_code(session):
    code = issue_otp(session, 1, "DANG_KY", SECRET)
    wrong = "000000" if code != "000000" else "000001"
    for _ in range(5):
        assert not verify_otp(session, 1, "DANG_KY", wrong, SECRET)
        session.commit()
    assert not verify_otp(session, 1, "DANG_KY", code, SECRET)


def test_expired_and_purpose_mismatch(session):
    code = issue_otp(session, 1, "DANG_KY", SECRET)
    assert not verify_otp(session, 1, "QUEN_MAT_KHAU", code, SECRET)
    session.execute(text("UPDATE ma_otp SET het_han_luc = '2000-01-01 00:00:00'"))
    assert not verify_otp(session, 1, "DANG_KY", code, SECRET)


def test_resend_cooldown_and_supersede(session):
    old = issue_otp(session, 1, "DANG_KY", SECRET)
    with pytest.raises(OtpCooldownError):
        issue_otp(session, 1, "DANG_KY", SECRET)
    session.execute(text("UPDATE ma_otp SET ngay_tao = '2000-01-01 00:00:00'"))
    new = issue_otp(session, 1, "DANG_KY", SECRET)
    assert not verify_otp(session, 1, "DANG_KY", old + "0", SECRET)
    assert verify_otp(session, 1, "DANG_KY", new, SECRET)


def test_reject_short_secret(session):
    with pytest.raises(ValueError):
        issue_otp(session, 1, "DANG_KY", b"short")


def test_configured_secret_requires_valid_hex():
    from app.services.otp import OtpSettings, configured_otp_secret
    assert configured_otp_secret(OtpSettings(_env_file=None, otp_secret="ab" * 32)) == bytes.fromhex("ab" * 32)
    with pytest.raises(ValueError):
        configured_otp_secret(OtpSettings(_env_file=None, otp_secret="short"))
    with pytest.raises(ValueError):
        configured_otp_secret(OtpSettings(_env_file=None, otp_secret="ab"))
