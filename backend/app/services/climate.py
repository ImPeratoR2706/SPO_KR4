import datetime as dt

from .. import db
from . import devices

MAX_POINTS = 120


def history(hours: int = 24) -> list:
    hours = max(1, min(72, hours))
    bucket_minutes = max(5, int(hours * 60 / MAX_POINTS))
    thermostats = devices.list_devices(device_type="thermostat")
    rows = db.fetch_all(
        "SELECT device_id, date_bin(make_interval(mins => %s::int), ts, timestamptz '2000-01-01') AS t, "
        "round(avg(temperature), 1) AS temperature, round(avg(humidity)) AS humidity, max(target) AS target "
        "FROM climate_readings WHERE ts >= now() - make_interval(hours => %s::int) "
        "GROUP BY device_id, t ORDER BY device_id, t",
        (bucket_minutes, hours),
    )
    points = {}
    for r in rows:
        points.setdefault(r["device_id"], []).append({
            "t": r["t"],
            "temperature": float(r["temperature"]),
            "humidity": int(r["humidity"]),
            "target": float(r["target"]),
        })
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    out = []
    for d in thermostats:
        series = points.get(d["id"], [])
        series.append({
            "t": now,
            "temperature": float(d["state"].get("current", 0)),
            "humidity": int(d["state"].get("humidity", 0)),
            "target": float(d["state"].get("target", 0)),
        })
        temps = [p["temperature"] for p in series]
        out.append({
            "device_id": d["id"],
            "name": d["name"],
            "room": d["room"],
            "room_name": d["room_name"],
            "floor": d["name"] == "Тёплый пол",
            "min": min(temps),
            "max": max(temps),
            "points": series,
        })
    return out


def record(items: list, conn) -> None:
    rows = [
        (d["id"], round(float(d["state"].get("current", 0)), 1), int(d["state"].get("humidity", 0)), float(d["state"].get("target", 0)))
        for d in items
        if d["type"] == "thermostat" and d["is_online"]
    ]
    if not rows:
        return
    values = ", ".join(["(%s, %s, %s, %s)"] * len(rows))
    db.execute(
        f"INSERT INTO climate_readings (device_id, temperature, humidity, target) VALUES {values}",
        tuple(v for row in rows for v in row),
        conn,
    )
