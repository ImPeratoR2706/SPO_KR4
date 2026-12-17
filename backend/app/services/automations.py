import datetime as dt
import re
from typing import Optional

from .. import db
from . import catalog, devices

TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")

SELECT = """
    SELECT a.id, a.name, a.run_at, a.target, a.state, a.enabled, a.last_run_on,
           a.created_by, u.full_name AS created_by_name
    FROM automations a
    LEFT JOIN users u ON u.id = a.created_by
"""


class AutomationNotFound(LookupError):
    pass


def list_automations() -> list:
    return db.fetch_all(SELECT + " ORDER BY a.run_at, a.id")


def get_automation(automation_id: int) -> dict:
    row = db.fetch_one(SELECT + " WHERE a.id = %s", (automation_id,))
    if not row:
        raise AutomationNotFound("Расписание не найдено")
    return row


def validate(run_at: str, target: dict, state: dict) -> None:
    if not TIME_RE.match(run_at or ""):
        raise catalog.StateError("Время должно быть в формате ЧЧ:ММ")
    matched = devices.match(target)
    if not matched:
        raise catalog.StateError("Под условие не подходит ни одно устройство")
    types = {d["type"] for d in matched}
    if len(types) != 1:
        raise catalog.StateError("Расписание должно управлять устройствами одного типа")
    catalog.normalize(matched[0]["type"], catalog.default_state(matched[0]["type"], rgb=True), state)


def create(name: str, run_at: str, target: dict, state: dict, user: dict) -> dict:
    name = (name or "").strip()
    if not name:
        raise catalog.StateError("Укажите название расписания")
    validate(run_at, target, state)
    row = db.fetch_one(
        "INSERT INTO automations (name, run_at, target, state, created_by) VALUES (%s, %s, %s, %s, %s) RETURNING id",
        (name[:120], run_at, db.json_param(target), db.json_param(state), user["id"]),
    )
    devices.log_event(f"Добавлено расписание «{name}» на {run_at}", "info", "user", user["id"])
    return get_automation(row["id"])


def set_enabled(automation_id: int, enabled: bool, user: dict) -> dict:
    automation = get_automation(automation_id)
    db.execute("UPDATE automations SET enabled = %s WHERE id = %s", (enabled, automation_id))
    devices.log_event(
        f"Расписание «{automation['name']}» {'включено' if enabled else 'отключено'}", "info", "user", user["id"]
    )
    return get_automation(automation_id)


def delete(automation_id: int, user: dict) -> None:
    automation = get_automation(automation_id)
    db.execute("DELETE FROM automations WHERE id = %s", (automation_id,))
    devices.log_event(f"Удалено расписание «{automation['name']}»", "warning", "user", user["id"])


def run(automation: dict, user: Optional[dict] = None, source: str = "automation") -> dict:
    with devices.LOCK, db.transaction() as conn:
        result = devices.apply_target(automation["target"], automation["state"], user, source, True, conn)
        devices.log_event(
            f"Расписание «{automation['name']}» выполнено — затронуто устройств: {len(result['updated'])}",
            "success",
            source,
            user["id"] if user else None,
            None,
            conn,
        )
    return result


def run_due(now: dt.datetime) -> int:
    today = now.date()
    window_start = (now - dt.timedelta(minutes=2)).time()
    current = now.time()
    executed = 0
    for automation in db.fetch_all(SELECT + " WHERE a.enabled ORDER BY a.run_at"):
        run_at = dt.datetime.strptime(automation["run_at"], "%H:%M").time()
        if automation["last_run_on"] == today.isoformat():
            continue
        in_window = window_start <= run_at <= current if window_start <= current else (run_at >= window_start or run_at <= current)
        if not in_window:
            continue
        db.execute("UPDATE automations SET last_run_on = %s WHERE id = %s", (today, automation["id"]))
        run(automation)
        executed += 1
    return executed
