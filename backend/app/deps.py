from typing import Optional

from fastapi import Depends, Header, HTTPException

from . import db
from .security import read_token


def current_user(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Требуется вход в систему")
    data = read_token(authorization[7:].strip())
    if not data:
        raise HTTPException(status_code=401, detail="Сессия истекла, войдите снова")
    user = db.fetch_one(
        "SELECT id, full_name, email, role, is_active, created_at FROM users WHERE id = %s",
        (data["sub"],),
    )
    if not user or not user["is_active"]:
        raise HTTPException(status_code=401, detail="Пользователь не найден или заблокирован")
    return user


def require_admin(user: dict = Depends(current_user)) -> dict:
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Доступно только администратору")
    return user
