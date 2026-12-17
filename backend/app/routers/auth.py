from fastapi import APIRouter, Depends, HTTPException

from .. import db
from ..deps import current_user
from ..schemas import DemoLoginIn, LoginIn, RegisterIn
from ..security import create_token, hash_password, verify_password
from ..services.devices import log_event

router = APIRouter(prefix="/auth", tags=["Авторизация"])

USER_FIELDS = "id, full_name, email, role, is_active, created_at"


def _session(user: dict) -> dict:
    return {"token": create_token(user["id"], user["role"]), "user": user}


@router.post("/register", status_code=201)
def register(body: RegisterIn):
    email = body.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Некорректный email")
    if db.fetch_one("SELECT id FROM users WHERE email = %s", (email,)):
        raise HTTPException(status_code=409, detail="Пользователь с таким email уже существует")
    user = db.fetch_one(
        f"INSERT INTO users (full_name, email, password_hash, role) VALUES (%s, %s, %s, 'resident') RETURNING {USER_FIELDS}",
        (body.full_name.strip(), email, hash_password(body.password)),
    )
    log_event(f"Новый жилец зарегистрирован: {user['full_name']}", "info", "system", user["id"])
    return _session(user)


@router.post("/login")
def login(body: LoginIn):
    row = db.fetch_one(
        f"SELECT {USER_FIELDS}, password_hash FROM users WHERE email = %s", (body.email.strip().lower(),)
    )
    if not row or not verify_password(body.password, row.pop("password_hash")):
        raise HTTPException(status_code=401, detail="Неверный email или пароль")
    if not row["is_active"]:
        raise HTTPException(status_code=403, detail="Учётная запись заблокирована администратором")
    return _session(row)


@router.post("/demo-login")
def demo_login(body: DemoLoginIn):
    email = "admin@smarthome.demo" if body.role == "admin" else "resident@smarthome.demo"
    user = db.fetch_one(f"SELECT {USER_FIELDS} FROM users WHERE email = %s", (email,))
    if not user:
        raise HTTPException(status_code=500, detail="Демо-пользователь не найден — выполните db/seed.sql")
    return _session(user)


@router.get("/me")
def me(user: dict = Depends(current_user)):
    return user
