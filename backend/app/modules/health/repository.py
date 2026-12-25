from sqlalchemy import text
from sqlalchemy.orm import Session


class HealthRepository:
    def database_is_available(self, session: Session) -> None:
        session.execute(text("SELECT 1"))
