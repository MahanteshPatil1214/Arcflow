"""ORM models. Importing this package registers every model, which is what
Alembic's autogenerate (see `alembic/env.py`) picks up."""

from app.models.project import Project
from app.models.user import User

__all__ = ["Project", "User"]
