from app.modules.simpul.repository import SimpulRepository
from app.modules.simpul.schema import ModuleStatus


class SimpulService:
    def __init__(self, repository: SimpulRepository | None = None) -> None:
        self.repository = repository

    def status(self) -> ModuleStatus:
        return ModuleStatus(module="SIMPUL FT", status="fondasi")
