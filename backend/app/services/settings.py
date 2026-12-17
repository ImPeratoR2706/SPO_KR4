from typing import Any

from .. import db

DEFAULTS = {"tariff": 6.5, "energy_plan": {"daily_kwh": 12}}


def get(key: str) -> Any:
    row = db.fetch_one("SELECT value FROM settings WHERE key = %s", (key,))
    return row["value"] if row else DEFAULTS.get(key)


def put(key: str, value: Any) -> Any:
    db.execute(
        "INSERT INTO settings (key, value) VALUES (%s, %s) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
        (key, db.json_param(value)),
    )
    return value


def tariff() -> float:
    try:
        return float(get("tariff"))
    except (TypeError, ValueError):
        return float(DEFAULTS["tariff"])
