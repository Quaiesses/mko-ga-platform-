from __future__ import annotations

from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import get_settings
from .store import get_store

security = HTTPBearer(auto_error=False)


def is_admin_email(email: str | None) -> bool:
    if not email:
        return False
    return email.strip().lower() in get_settings().admin_email_set


def with_admin_flag(user: dict) -> dict:
    return {**user, "is_admin": is_admin_email(user.get("email"))}


def create_access_token(user_id: str, email: str) -> str:
    settings = get_settings()
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc)
        + timedelta(hours=settings.jwt_expire_hours),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> dict:
    settings = get_settings()
    secret = settings.jwt_secret
    if settings.auth_mode == "supabase" and settings.supabase_jwt_secret:
        secret = settings.supabase_jwt_secret
    try:
        return jwt.decode(
            token,
            secret,
            algorithms=[settings.jwt_algorithm, "HS256"],
            options={"verify_aud": False},
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Недействительный или просроченный токен",
        ) from exc


def _user_from_supabase_token(token: str) -> dict:
    """Проверка access token через Auth API (поддержка новых alg / JWT keys)."""
    from .supabase_client import get_anon_client

    try:
        res = get_anon_client().auth.get_user(token)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Недействительный или просроченный токен",
        ) from exc
    if not res or not res.user:
        raise HTTPException(status_code=401, detail="Недействительный или просроченный токен")
    meta = res.user.user_metadata or {}
    email = res.user.email or ""
    return with_admin_flag(
        {
            "id": str(res.user.id),
            "email": email,
            "display_name": meta.get("display_name")
            or (email.split("@")[0] if email else str(res.user.id)),
        }
    )


async def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(security),
) -> dict:
    if creds is None or not creds.credentials:
        raise HTTPException(status_code=401, detail="Требуется авторизация")

    settings = get_settings()
    if settings.auth_mode == "supabase":
        return _user_from_supabase_token(creds.credentials)

    payload = decode_token(creds.credentials)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Некорректный токен")
    user = get_store().get_user(user_id)
    if not user:
        raise HTTPException(status_code=401, detail="Пользователь не найден")
    return with_admin_flag(user)


async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if not user.get("is_admin"):
        raise HTTPException(status_code=403, detail="Требуются права администратора")
    return user
