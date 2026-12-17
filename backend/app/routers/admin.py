from fastapi import APIRouter, Depends, HTTPException

from .. import db
from ..deps import require_admin
from ..schemas import DeviceCreate, DeviceUpdate, PlanIn, RoomCreate, RoomUpdate, TariffIn, UserCreate, UserUpdate
from ..security import hash_password
from ..services import catalog, devices, plan, settings

router = APIRouter(prefix="/admin", tags=["Администрирование"])

USER_FIELDS = "id, full_name, email, role, is_active, created_at"
ROLES = ("resident", "admin")


@router.get("/users")
def list_users(admin: dict = Depends(require_admin)):
    return db.fetch_all(f"SELECT {USER_FIELDS} FROM users ORDER BY id")


@router.post("/users", status_code=201)
def create_user(body: UserCreate, admin: dict = Depends(require_admin)):
    email = body.email.strip().lower()
    if body.role not in ROLES:
        raise HTTPException(status_code=400, detail="Недопустимая роль")
    if "@" not in email:
        raise HTTPException(status_code=400, detail="Некорректный email")
    if db.fetch_one("SELECT id FROM users WHERE email = %s", (email,)):
        raise HTTPException(status_code=409, detail="Пользователь с таким email уже существует")
    user = db.fetch_one(
        f"INSERT INTO users (full_name, email, password_hash, role) VALUES (%s, %s, %s, %s) RETURNING {USER_FIELDS}",
        (body.full_name.strip(), email, hash_password(body.password), body.role),
    )
    devices.log_event(f"Администратор добавил пользователя {user['full_name']}", "info", "user", admin["id"])
    return user


@router.patch("/users/{user_id}")
def update_user(user_id: int, body: UserUpdate, admin: dict = Depends(require_admin)):
    target = db.fetch_one(f"SELECT {USER_FIELDS} FROM users WHERE id = %s", (user_id,))
    if not target:
        raise HTTPException(status_code=404, detail="Пользователь не найден")
    if user_id == admin["id"] and (body.role == "resident" or body.is_active is False):
        raise HTTPException(status_code=400, detail="Нельзя понизить или заблокировать самого себя")
    sets, params = [], []
    if body.full_name is not None:
        sets.append("full_name = %s")
        params.append(body.full_name.strip())
    if body.role is not None:
        if body.role not in ROLES:
            raise HTTPException(status_code=400, detail="Недопустимая роль")
        sets.append("role = %s")
        params.append(body.role)
    if body.is_active is not None:
        sets.append("is_active = %s")
        params.append(body.is_active)
    if body.password is not None:
        sets.append("password_hash = %s")
        params.append(hash_password(body.password))
    if not sets:
        return target
    params.append(user_id)
    user = db.fetch_one(f"UPDATE users SET {', '.join(sets)} WHERE id = %s RETURNING {USER_FIELDS}", tuple(params))
    devices.log_event(f"Администратор изменил пользователя {user['full_name']}", "info", "user", admin["id"])
    return user


@router.delete("/users/{user_id}")
def delete_user(user_id: int, admin: dict = Depends(require_admin)):
    if user_id == admin["id"]:
        raise HTTPException(status_code=400, detail="Нельзя удалить самого себя")
    user = db.fetch_one("DELETE FROM users WHERE id = %s RETURNING full_name", (user_id,))
    if not user:
        raise HTTPException(status_code=404, detail="Пользователь не найден")
    devices.log_event(f"Администратор удалил пользователя {user['full_name']}", "warning", "user", admin["id"])
    return {"ok": True}


@router.post("/devices", status_code=201)
def create_device(body: DeviceCreate, admin: dict = Depends(require_admin)):
    if body.type not in catalog.TYPE_LABELS:
        raise HTTPException(status_code=400, detail="Неизвестный тип устройства")
    if not db.fetch_one("SELECT id FROM rooms WHERE id = %s", (body.room_id,)):
        raise HTTPException(status_code=404, detail="Комната не найдена")
    row = db.fetch_one(
        "INSERT INTO devices (room_id, name, type, power_w, state) VALUES (%s, %s, %s, %s, %s) RETURNING id",
        (body.room_id, body.name.strip(), body.type, body.power_w,
         db.json_param(catalog.default_state(body.type, body.rgb))),
    )
    device = devices.get_device(row["id"])
    devices.log_event(f"Добавлено устройство «{device['name']}» ({device['room_name']})", "success", "user",
                      admin["id"], device["id"])
    return device


@router.patch("/devices/{device_id}")
def update_device(device_id: int, body: DeviceUpdate, admin: dict = Depends(require_admin)):
    devices.get_device(device_id)
    sets, params = [], []
    if body.name is not None:
        sets.append("name = %s")
        params.append(body.name.strip())
    if body.room_id is not None:
        if not db.fetch_one("SELECT id FROM rooms WHERE id = %s", (body.room_id,)):
            raise HTTPException(status_code=404, detail="Комната не найдена")
        sets.append("room_id = %s")
        params.append(body.room_id)
    if body.power_w is not None:
        sets.append("power_w = %s")
        params.append(body.power_w)
    if body.is_online is not None:
        sets.append("is_online = %s")
        params.append(body.is_online)
    if sets:
        params.append(device_id)
        db.execute(f"UPDATE devices SET {', '.join(sets)}, updated_at = now() WHERE id = %s", tuple(params))
    device = devices.get_device(device_id)
    devices.log_event(f"Изменены настройки устройства «{device['name']}»", "info", "user", admin["id"], device_id)
    return device


@router.delete("/devices/{device_id}")
def delete_device(device_id: int, admin: dict = Depends(require_admin)):
    device = devices.get_device(device_id)
    db.execute("DELETE FROM devices WHERE id = %s", (device_id,))
    devices.log_event(f"Удалено устройство «{device['name']}» ({device['room_name']})", "warning", "user", admin["id"])
    return {"ok": True}


@router.patch("/rooms/{room_id}")
def update_room(room_id: int, body: RoomUpdate, admin: dict = Depends(require_admin)):
    room = db.fetch_one(
        "UPDATE rooms SET name = %s WHERE id = %s RETURNING id, slug, name, icon, plan_x, plan_y, plan_w, plan_h, sort_order",
        (body.name.strip(), room_id),
    )
    if not room:
        raise HTTPException(status_code=404, detail="Комната не найдена")
    devices.log_event(f"Комната переименована в «{room['name']}»", "info", "user", admin["id"])
    return room


@router.put("/plan")
def save_plan(body: PlanIn, admin: dict = Depends(require_admin)):
    return plan.save([r.model_dump() for r in body.rooms], [d.model_dump() for d in body.devices], admin)


@router.post("/rooms", status_code=201)
def create_room(body: RoomCreate, admin: dict = Depends(require_admin)):
    if body.plan_x is None or body.plan_y is None:
        spot = plan.free_spot(body.plan_w, body.plan_h)
        if not spot:
            raise HTTPException(status_code=400, detail="На плане нет свободного места для новой комнаты")
        rect = spot
    else:
        rect = {"plan_x": body.plan_x, "plan_y": body.plan_y, "plan_w": body.plan_w, "plan_h": body.plan_h}
    return plan.create_room(body.name, body.icon, rect, admin)


@router.delete("/rooms/{room_id}")
def delete_room(room_id: int, admin: dict = Depends(require_admin)):
    try:
        plan.delete_room(room_id, admin)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    return {"ok": True}


@router.get("/settings")
def get_settings(admin: dict = Depends(require_admin)):
    return {"tariff": settings.tariff(), "energy_plan": settings.get("energy_plan")}


@router.put("/settings")
def put_settings(body: TariffIn, admin: dict = Depends(require_admin)):
    settings.put("tariff", body.tariff)
    if body.daily_kwh is not None:
        settings.put("energy_plan", {"daily_kwh": body.daily_kwh})
    devices.log_event(f"Тариф на электроэнергию изменён: {body.tariff:g} ₽ за кВт·ч", "info", "user", admin["id"])
    return {"tariff": settings.tariff(), "energy_plan": settings.get("energy_plan")}
