import re
from typing import Optional

from .. import db
from . import catalog, devices

ICONS = ["sofa", "kitchen", "bed", "desk", "door", "bath", "room"]
MIN_SIZE = 100
MAX_X = 2400
MAX_Y = 1600

TRANSLIT = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e", "ж": "zh", "з": "z", "и": "i", "й": "y",
    "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u", "ф": "f",
    "х": "h", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sch", "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
}

ROOM_FIELDS = "id, slug, name, icon, plan_x, plan_y, plan_w, plan_h, sort_order"


def slugify(name: str) -> str:
    base = "".join(TRANSLIT.get(ch, ch) for ch in name.lower())
    base = re.sub(r"[^a-z0-9]+", "-", base).strip("-")[:30] or "room"
    slug, n = base, 2
    while db.fetch_one("SELECT id FROM rooms WHERE slug = %s", (slug,)):
        slug = f"{base}-{n}"
        n += 1
    return slug


def _overlap(a: dict, b: dict) -> bool:
    return (a["plan_x"] < b["plan_x"] + b["plan_w"] and b["plan_x"] < a["plan_x"] + a["plan_w"]
            and a["plan_y"] < b["plan_y"] + b["plan_h"] and b["plan_y"] < a["plan_y"] + a["plan_h"])


def _check_rect(r: dict) -> None:
    for key in ("plan_x", "plan_y", "plan_w", "plan_h"):
        if not isinstance(r.get(key), int):
            raise catalog.StateError("Координаты комнаты должны быть целыми числами")
    if r["plan_w"] < MIN_SIZE or r["plan_h"] < MIN_SIZE:
        raise catalog.StateError(f"Комната «{r.get('name', '')}» слишком маленькая (минимум {MIN_SIZE // 100} × {MIN_SIZE // 100} м)")
    if r["plan_x"] < 0 or r["plan_y"] < 0 or r["plan_x"] + r["plan_w"] > MAX_X or r["plan_y"] + r["plan_h"] > MAX_Y:
        raise catalog.StateError(f"Комната «{r.get('name', '')}» выходит за границы плана")


def _check_overlaps(rooms: list) -> None:
    for i, a in enumerate(rooms):
        for b in rooms[i + 1:]:
            if _overlap(a, b):
                raise catalog.StateError(f"Комнаты «{a['name']}» и «{b['name']}» пересекаются")


def list_rooms(conn=None) -> list:
    return db.fetch_all(f"SELECT {ROOM_FIELDS} FROM rooms ORDER BY sort_order, id", (), conn)


def save(rooms: list, device_positions: list, admin: dict) -> dict:
    with devices.LOCK, db.transaction() as conn:
        current = {r["id"]: r for r in list_rooms(conn)}
        merged = {rid: dict(r) for rid, r in current.items()}
        for r in rooms:
            rid = r.get("id")
            if rid not in merged:
                raise catalog.StateError(f"Комната #{rid} не найдена")
            for key in ("plan_x", "plan_y", "plan_w", "plan_h"):
                if key in r and r[key] is not None:
                    merged[rid][key] = int(round(r[key]))
            if r.get("name"):
                merged[rid]["name"] = str(r["name"]).strip()[:80]
            if r.get("icon"):
                if r["icon"] not in ICONS:
                    raise catalog.StateError("Недопустимый значок комнаты")
                merged[rid]["icon"] = r["icon"]
        for r in merged.values():
            _check_rect(r)
        _check_overlaps(list(merged.values()))
        for r in merged.values():
            db.execute(
                "UPDATE rooms SET name = %s, icon = %s, plan_x = %s, plan_y = %s, plan_w = %s, plan_h = %s WHERE id = %s",
                (r["name"], r["icon"], r["plan_x"], r["plan_y"], r["plan_w"], r["plan_h"], r["id"]),
                conn,
            )
        known = {d["id"]: d for d in devices.list_devices(conn=conn)}
        moved = 0
        for p in device_positions:
            did = p.get("id")
            if did not in known:
                raise catalog.StateError(f"Устройство #{did} не найдено")
            room_id = p.get("room_id", known[did]["room_id"])
            if room_id not in merged:
                raise catalog.StateError("Комната для устройства не найдена")
            x, y = p.get("plan_x"), p.get("plan_y")
            if x is not None and y is not None:
                r = merged[room_id]
                x, y = int(round(x)), int(round(y))
                if not (r["plan_x"] <= x <= r["plan_x"] + r["plan_w"] and r["plan_y"] <= y <= r["plan_y"] + r["plan_h"]):
                    raise catalog.StateError(f"Устройство «{known[did]['name']}» стоит за пределами комнаты «{r['name']}»")
            else:
                x = y = None
            if room_id != known[did]["room_id"] or x != known[did].get("plan_x") or y != known[did].get("plan_y"):
                moved += 1
            db.execute("UPDATE devices SET room_id = %s, plan_x = %s, plan_y = %s WHERE id = %s", (room_id, x, y, did), conn)
        devices.log_event(
            f"Администратор обновил план дома: комнат {len(merged)}, перемещено устройств {moved}",
            "info", "user", admin["id"], None, conn,
        )
        return {"rooms": list_rooms(conn), "devices": devices.list_devices(conn=conn)}


def create_room(name: str, icon: str, rect: dict, admin: dict) -> dict:
    name = name.strip()
    if not name:
        raise catalog.StateError("Укажите название комнаты")
    if icon not in ICONS:
        raise catalog.StateError("Недопустимый значок комнаты")
    new = {"name": name, "plan_x": int(rect["plan_x"]), "plan_y": int(rect["plan_y"]),
           "plan_w": int(rect["plan_w"]), "plan_h": int(rect["plan_h"])}
    _check_rect(new)
    with devices.LOCK, db.transaction() as conn:
        rooms = list_rooms(conn)
        _check_overlaps(rooms + [new])
        order = max((r["sort_order"] for r in rooms), default=0) + 1
        room = db.fetch_one(
            f"INSERT INTO rooms (slug, name, icon, plan_x, plan_y, plan_w, plan_h, sort_order) "
            f"VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING {ROOM_FIELDS}",
            (slugify(name), name[:80], icon, new["plan_x"], new["plan_y"], new["plan_w"], new["plan_h"], order),
            conn,
        )
        devices.log_event(f"Добавлена комната «{room['name']}»", "success", "user", admin["id"], None, conn)
        return room


def delete_room(room_id: int, admin: dict) -> None:
    room = db.fetch_one(f"SELECT {ROOM_FIELDS} FROM rooms WHERE id = %s", (room_id,))
    if not room:
        raise LookupError("Комната не найдена")
    count = db.fetch_one("SELECT count(*) AS n FROM devices WHERE room_id = %s", (room_id,))["n"]
    if count:
        raise catalog.StateError(f"В комнате «{room['name']}» есть устройства ({count}) — сначала перенесите их в другие комнаты")
    if db.fetch_one("SELECT count(*) AS n FROM rooms")["n"] <= 1:
        raise catalog.StateError("Нельзя удалить последнюю комнату")
    db.execute("DELETE FROM rooms WHERE id = %s", (room_id,))
    devices.log_event(f"Удалена комната «{room['name']}»", "warning", "user", admin["id"])


def free_spot(width: int = 300, height: int = 250) -> Optional[dict]:
    rooms = list_rooms()
    for y in range(0, MAX_Y - height + 1, 10):
        for x in range(0, MAX_X - width + 1, 10):
            cand = {"plan_x": x, "plan_y": y, "plan_w": width, "plan_h": height}
            if not any(_overlap(cand, r) for r in rooms):
                return cand
    return None
