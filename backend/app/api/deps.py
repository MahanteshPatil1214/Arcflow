"""Reusable FastAPI dependencies (authentication, ...)."""

import jwt
from fastapi import Depends, Header, HTTPException, Query, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import decode_token
from app.models.project import Project
from app.models.share import ProjectShare
from app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/login")

_CREDENTIALS_ERROR = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Could not validate credentials",
    headers={"WWW-Authenticate": "Bearer"},
)


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the bearer token from the `Authorization` header to a user."""
    try:
        user_id = decode_token(token)
    except jwt.InvalidTokenError as error:
        raise _CREDENTIALS_ERROR from error

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise _CREDENTIALS_ERROR
    return user


def get_optional_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User | None:
    """Resolve a bearer token (header only) to a user, or None when there is
    no valid session. Never raises — share links let unauthenticated users
    in through a separate path."""
    if authorization is None or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1]
    try:
        user_id = decode_token(token)
    except jwt.InvalidTokenError:
        return None
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        return None
    return user


def resolve_project_access(
    project_id: str,
    user: User | None,
    share_token: str | None,
    db: Session,
) -> str | None:
    """The caller's access level on a project: 'owner', 'view', 'edit', or
    None when they may not see it at all.

    Owners always win. A share token grants its role (view/edit) even to
    someone with no account. Unknown or foreign projects return None so
    callers can turn that into a 404 and never leak existence."""
    if user is not None:
        project = db.get(Project, project_id)
        if project is not None and project.owner_id == user.id:
            return "owner"
    if share_token is not None:
        share = db.scalar(
            select(ProjectShare).where(ProjectShare.token == share_token)
        )
        if share is not None and share.project_id == project_id:
            return share.role
    return None


def require_access(access: str | None, write: bool = False) -> str:
    """Turn an access level into an HTTP error when it is insufficient."""
    if access is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    if write and access == "view":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="This share link is view-only"
        )
    return access


def project_access(
    project_id: str,
    user: User | None = Depends(get_optional_user),
    share_token: str | None = Query(default=None, alias="share"),
    db: Session = Depends(get_db),
) -> str | None:
    """The caller's access level on a project: 'owner', 'view', 'edit', or
    None when they may not see it at all. Routes turn None into 404."""
    return resolve_project_access(project_id, user, share_token, db)
