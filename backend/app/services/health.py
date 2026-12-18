from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.repositories.health import check_database


def database_available(session: Session) -> bool:
    try:
        check_database(session)
        return True
    except SQLAlchemyError:
        return False
