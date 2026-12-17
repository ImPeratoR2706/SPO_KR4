import threading
from typing import Callable, Optional

from .. import db
from . import catalog

LOCK = threading.RLock()

DEVICE_SELECT = """
    SELECT d.id, d.room_id, r.slug AS room, r.name AS room_name, d.name, d.type,
           d.state, d.power_w, d.is_online, d.plan_x, d.plan_y, d.updated_at
    FROM devices d
    JOIN rooms r ON r.id = d.room_id
"""


class DeviceNotFound(LookupError):
    pass


def _run(conn, fn: Callable):
    if conn is not None:
        return fn(conn)
    with db.transaction() as c:
        return fn(c)


def decorate(device: dict) -> dict:
    device["power"] = round(catalog.power(device), 1)
    device["active"] = catalog.is_active(device)
    return device


def list_devices(room: Optional[str] = None, device_type: Optional[str] = None, conn=None) -> list:
    clauses, params = [], []
    if room:
        clauses.append("r.slug = %s")
        params.append(room)
    if device_type:
        clauses.append("d.type = %s")
        params.append(device_type)
    sql = DEVICE_SELECT
    if clauses:
        sql += " WHERE " + " AND ".join(clauses)
    sql += " ORDER BY r.sort_order, d.id"
    return [decorate(d) for d in db.fetch_all(sql, tuple(params), conn)]


def get_device(device_id: int, conn=None) -> dict:
    device = db.fetch_one(DEVICE_SELECT + " WHERE d.id = %s", (device_id,), conn)
    if not device:
        raise DeviceNotFound(f"Устройство #{device_id} не найдено")
    return decorate(device)


def log_event(message: str, kind: str = "info", source: str = "user", user_id: Optional[int] = None,
              device_id: Optional[int] = None, conn=None) -> None:
    db.execute(
        "INSERT INTO events (user_id, device_id, kind, source, message) VALUES (%s, %s, %s, %s, %s)",
        (user_id, device_id, kind, source, message[:300]),
        conn,
    )


def write_state(device_id: int, changes: dict, conn) -> None:
    db.execute(
        "UPDATE devices SET state = state || %s, updated_at = now() WHERE id = %s",
        (db.json_param(changes), device_id),
        conn,
    )


def update_state(device_id: int, patch: dict, user: Optional[dict] = None, source: str = "user",
                 quiet: bool = False, conn=None) -> dict:
    def work(c):
        device = get_device(device_id, c)
        if not device["is_online"]:
            raise catalog.StateError(f"Устройство «{device['name']}» не в сети")
        changes = catalog.normalize(device["type"], device["state"], patch)
        if not changes:
            return device
        write_state(device_id, changes, c)
        new_state = {**device["state"], **changes}
        if not quiet:
            text = catalog.describe(device["type"], changes, new_state)
            log_event(
                f"{device['name']} ({device['room_name']}): {text}",
                catalog.event_kind(device["type"], changes),
                source,
                user["id"] if user else None,
                device_id,
                c,
            )
        device["state"] = new_state
        return decorate(device)

    with LOCK:
        return _run(conn, work)


def match(target: dict, conn=None) -> list:
    if not isinstance(target, dict) or "type" not in target and "id" not in target:
        raise catalog.StateError("Цель должна содержать тип устройства или его id")
    devices = list_devices(conn=conn)
    result = []
    for d in devices:
        if "id" in target and d["id"] != target["id"]:
            continue
        if target.get("type") and d["type"] != target["type"]:
            continue
        room = target.get("room", "*")
        if room not in (None, "*") and d["room"] != room:
            continue
        if target.get("name") and d["name"] != target["name"]:
            continue
        result.append(d)
    return result


def apply_target(target: dict, state: dict, user: Optional[dict] = None, source: str = "user",
                 quiet: bool = False, conn=None) -> dict:
    def work(c):
        updated, errors = [], []
        for d in match(target, c):
            if not d["is_online"]:
                continue
            try:
                updated.append(update_state(d["id"], state, user, source, quiet, c))
            except catalog.StateError as exc:
                errors.append(f"{d['name']}: {exc}")
        return {"updated": updated, "errors": errors}

    with LOCK:
        return _run(conn, work)
