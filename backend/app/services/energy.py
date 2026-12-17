import datetime as dt
import math

from .. import db
from . import catalog, devices, settings

CATEGORIES = [
    ("climate", "Климат", ["thermostat"]),
    ("kitchen", "Кухня", ["kettle"]),
    ("laundry", "Стирка", ["washer"]),
    ("light", "Освещение", ["light"]),
    ("media", "Медиа", ["tv", "speaker"]),
    ("air", "Уборка и воздух", ["vacuum", "purifier"]),
    ("sockets", "Розетки", ["socket"]),
    ("other", "Безопасность и прочее", ["lock", "alarm", "water", "curtains"]),
]

RATING = [("A", 8.0), ("B", 11.0), ("C", 15.0), ("D", 19.0), ("E", 24.0), ("F", math.inf)]

PERIODS = {
    "day": {"buckets": 24, "unit": "hour", "label": "за сутки"},
    "week": {"buckets": 7, "unit": "day", "label": "за неделю"},
    "month": {"buckets": 30, "unit": "day", "label": "за 30 дней"},
}

WEEKDAYS = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"]


def category_of(device_type: str) -> str:
    for key, _, types in CATEGORIES:
        if device_type in types:
            return key
    return "other"


def rating_for(daily_kwh: float) -> dict:
    for index, (letter, limit) in enumerate(RATING):
        if daily_kwh <= limit:
            return {"letter": letter, "index": index, "limit": None if limit == math.inf else limit}
    return {"letter": "F", "index": len(RATING) - 1, "limit": None}


def _bounds(period: str) -> tuple:
    info = PERIODS[period]
    now = db.fetch_one("SELECT now() AS now, date_trunc('hour', now()) AS hour, date_trunc('day', now()) AS day")
    if info["unit"] == "hour":
        end = dt.datetime.fromisoformat(now["hour"])
        start = end - dt.timedelta(hours=info["buckets"] - 1)
        step = dt.timedelta(hours=1)
    else:
        end = dt.datetime.fromisoformat(now["day"])
        start = end - dt.timedelta(days=info["buckets"] - 1)
        step = dt.timedelta(days=1)
    return start, end, step, info


def _bucket_label(moment: dt.datetime, unit: str) -> str:
    if unit == "hour":
        return moment.strftime("%H:00")
    return f"{WEEKDAYS[moment.weekday()]} {moment.strftime('%d.%m')}"


def summary(period: str = "day") -> dict:
    if period not in PERIODS:
        period = "day"
    start, end, step, info = _bounds(period)
    unit = info["unit"]
    span = step * info["buckets"]
    trunc = "hour" if unit == "hour" else "day"
    rows = db.fetch_all(
        f"SELECT date_trunc('{trunc}', hour_start) AS bucket, sum(wh) AS wh FROM energy_log "
        "WHERE hour_start >= %s GROUP BY bucket ORDER BY bucket",
        (start,),
    )
    by_bucket = {dt.datetime.fromisoformat(r["bucket"]): float(r["wh"]) for r in rows}
    series = []
    moment = start
    while moment <= end:
        wh = by_bucket.get(moment, 0.0)
        series.append({
            "t": moment.isoformat(),
            "label": _bucket_label(moment, unit),
            "kwh": round(wh / 1000, 3),
            "current": moment == end,
        })
        moment += step
    total_kwh = sum(p["kwh"] for p in series)

    previous = db.fetch_one(
        "SELECT COALESCE(sum(wh), 0) AS wh FROM energy_log WHERE hour_start >= %s AND hour_start < %s",
        (start - span, start),
    )
    previous_kwh = float(previous["wh"]) / 1000

    device_rows = db.fetch_all(
        "SELECT device_id, sum(wh) AS wh FROM energy_log WHERE hour_start >= %s GROUP BY device_id",
        (start,),
    )
    used = {r["device_id"]: float(r["wh"]) / 1000 for r in device_rows}
    live = devices.list_devices()
    tariff = settings.tariff()
    top = sorted(
        (
            {
                "id": d["id"],
                "name": d["name"],
                "type": d["type"],
                "room": d["room"],
                "room_name": d["room_name"],
                "kwh": round(used.get(d["id"], 0.0), 3),
                "cost": round(used.get(d["id"], 0.0) * tariff, 2),
                "share": round(used.get(d["id"], 0.0) / total_kwh * 100, 1) if total_kwh else 0,
                "power_now": d["power"],
            }
            for d in live
        ),
        key=lambda x: x["kwh"],
        reverse=True,
    )
    categories = []
    for key, label, types in CATEGORIES:
        kwh = sum(t["kwh"] for t in top if t["type"] in types)
        categories.append({"key": key, "label": label, "kwh": round(kwh, 3), "share": round(kwh / total_kwh * 100, 1) if total_kwh else 0})
    rooms = {}
    for t in top:
        room = rooms.setdefault(t["room"], {"room": t["room"], "room_name": t["room_name"], "kwh": 0.0})
        room["kwh"] += t["kwh"]
    room_list = sorted(({**r, "kwh": round(r["kwh"], 3)} for r in rooms.values()), key=lambda r: r["kwh"], reverse=True)

    hours_elapsed = max(1.0, (dt.datetime.now(start.tzinfo) - start).total_seconds() / 3600)
    daily_kwh = total_kwh / hours_elapsed * 24 if unit == "hour" else total_kwh / max(1.0, hours_elapsed / 24)
    plan = settings.get("energy_plan") or {}
    return {
        "period": period,
        "period_label": info["label"],
        "unit": unit,
        "tariff": tariff,
        "series": series,
        "total_kwh": round(total_kwh, 2),
        "cost": round(total_kwh * tariff, 2),
        "previous_kwh": round(previous_kwh, 2),
        "change": round((total_kwh - previous_kwh) / previous_kwh * 100, 1) if previous_kwh else None,
        "average_kwh": round(total_kwh / len(series), 3) if series else 0,
        "daily_kwh": round(daily_kwh, 2),
        "daily_plan": plan.get("daily_kwh", 12),
        "forecast_month_cost": round(daily_kwh * 30 * tariff),
        "rating": rating_for(daily_kwh),
        "rating_scale": [{"letter": letter, "limit": None if limit == math.inf else limit} for letter, limit in RATING],
        "power_now": round(sum(d["power"] for d in live), 1),
        "categories": categories,
        "top": top[:8],
        "rooms": room_list,
        "tips": tips(live, used, total_kwh, daily_kwh, tariff),
    }


def tips(live: list, used: dict, total_kwh: float, daily_kwh: float, tariff: float) -> list:
    out = []
    now = dt.datetime.now()
    by_room_curtains = {d["room"]: d["state"].get("position", 0) for d in live if d["type"] == "curtains"}
    day_lights = [d for d in live if d["type"] == "light" and d["state"].get("on") and by_room_curtains.get(d["room"], 0) >= 50]
    if 9 <= now.hour < 16 and day_lights:
        watts = sum(d["power"] for d in day_lights)
        out.append({
            "icon": "sun",
            "title": "Днём горит свет при открытых шторах",
            "text": ", ".join(f"{d['name']} ({d['room_name']})" for d in day_lights[:3]) + " — естественного света сейчас достаточно.",
            "saving": round(watts / 1000 * 5 * 30 * tariff),
        })
    climate_kwh = sum(v for k, v in used.items() for d in live if d["id"] == k and d["type"] == "thermostat")
    warm = [d for d in live if d["type"] == "thermostat" and "пол" not in d["name"].lower() and d["state"].get("mode") != "off" and d["state"].get("target", 0) > 22.5]
    if warm:
        out.append({
            "icon": "thermo",
            "title": "Снизьте температуру на 1°",
            "text": "Целевая температура выше 22,5° в: " + ", ".join(d["room_name"] for d in warm[:3]) + ". Каждый градус — около 6% энергии на климат.",
            "saving": round(climate_kwh / max(1, total_kwh) * daily_kwh * 0.06 * 30 * tariff),
        })
    turbo = [d for d in live if d["type"] == "purifier" and d["state"].get("on") and d["state"].get("mode") == "turbo"]
    if turbo:
        out.append({
            "icon": "fan",
            "title": "Очиститель воздуха в режиме «Турбо»",
            "text": "В режиме «Авто» он потребляет на 40% меньше, а воздух уже чистый.",
            "saving": round(turbo[0]["power_w"] * 0.6 / 1000 * 12 * 30 * tariff),
        })
    kettles = [d for d in live if d["type"] == "kettle" and d["state"].get("target", 100) >= 100]
    if kettles and used.get(kettles[0]["id"], 0) > 0:
        share = used.get(kettles[0]["id"], 0) / max(total_kwh, 0.001)
        out.append({
            "icon": "kettle",
            "title": "Для чая хватит 80°",
            "text": "Зелёный и белый чай заваривают при 70–80° — чайник будет греться заметно быстрее.",
            "saving": max(1, round(share * daily_kwh * 0.2 * 30 * tariff)),
        })
    sockets = [d for d in live if d["type"] == "socket" and d["state"].get("on")]
    if sockets and (now.hour >= 23 or now.hour < 7):
        out.append({
            "icon": "plug",
            "title": "Компьютер работает ночью",
            "text": f"«{sockets[0]['name']}» включена — выключите её на ночь, если компьютер не нужен.",
            "saving": round(sockets[0]["power_w"] * 0.5 / 1000 * 7 * 30 * tariff),
        })
    if total_kwh:
        top_id, top_kwh = max(used.items(), key=lambda kv: kv[1], default=(None, 0))
        top_device = next((d for d in live if d["id"] == top_id), None)
        if top_device and top_kwh / total_kwh > 0.2:
            out.append({
                "icon": "zap",
                "title": f"Главный потребитель — «{top_device['name']}»",
                "text": f"На него приходится {round(top_kwh / total_kwh * 100)}% энергии за выбранный период.",
                "saving": None,
            })
    if daily_kwh > (settings.get("energy_plan") or {}).get("daily_kwh", 12):
        out.append({
            "icon": "alert",
            "title": "Расход выше плана",
            "text": f"Дом тратит {daily_kwh:.1f} кВт·ч в сутки при плане {(settings.get('energy_plan') or {}).get('daily_kwh', 12)} кВт·ч.".replace(".", ",", 1),
            "saving": None,
        })
    if not out:
        out.append({"icon": "check", "title": "Отлично!", "text": "Дом расходует энергию экономно — советов пока нет.", "saving": None})
    out.sort(key=lambda t: t["saving"] or 0, reverse=True)
    return out[:5]


def record(items: list, seconds: float, conn) -> None:
    rows = [(d["id"], round(catalog.power(d) * seconds / 3600, 4)) for d in items]
    rows = [r for r in rows if r[1] > 0]
    if not rows:
        return
    values = ", ".join(["(date_trunc('hour', now()), %s, %s)"] * len(rows))
    params = tuple(v for row in rows for v in row)
    db.execute(
        f"INSERT INTO energy_log (hour_start, device_id, wh) VALUES {values} "
        "ON CONFLICT (hour_start, device_id) DO UPDATE SET wh = energy_log.wh + EXCLUDED.wh",
        params,
        conn,
    )
