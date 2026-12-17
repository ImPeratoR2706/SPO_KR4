import datetime as dt

from .. import db
from . import devices, timeline


def summary() -> dict:
    items = devices.list_devices()
    lights = [d for d in items if d["type"] == "light"]
    climate = [d for d in items if d["type"] == "thermostat" and d["name"] != "Тёплый пол"]
    climate = climate or [d for d in items if d["type"] == "thermostat"]
    lock = next((d for d in items if d["type"] == "lock"), None)
    alarm = next((d for d in items if d["type"] == "alarm"), None)
    water = next((d for d in items if d["type"] == "water"), None)
    now = dt.datetime.now()
    hour = now.hour + now.minute / 60
    rooms = db.fetch_all("SELECT id, slug, name, icon FROM rooms ORDER BY sort_order, id")
    per_room = []
    for room in rooms:
        in_room = [d for d in items if d["room"] == room["slug"]]
        thermo = next((d for d in in_room if d["type"] == "thermostat"), None)
        per_room.append({
            **room,
            "devices": len(in_room),
            "active": sum(1 for d in in_room if d["active"]),
            "lights_on": sum(1 for d in in_room if d["type"] == "light" and d["state"].get("on")),
            "temperature": thermo["state"].get("current") if thermo else None,
            "power": round(sum(d["power"] for d in in_room), 1),
        })
    return {
        "lights_on": sum(1 for d in lights if d["state"].get("on")),
        "lights_total": len(lights),
        "avg_temp": round(sum(d["state"]["current"] for d in climate) / len(climate), 1) if climate else None,
        "avg_humidity": round(sum(d["state"].get("humidity", 0) for d in climate) / len(climate)) if climate else None,
        "power": round(sum(d["power"] for d in items), 1),
        "devices_total": len(items),
        "devices_active": sum(1 for d in items if d["active"]),
        "outside_temp": timeline.outside_temperature(hour),
        "phase": timeline.phase(hour),
        "security": {
            "locked": lock["state"].get("locked") if lock else None,
            "alarm": alarm["state"].get("mode") if alarm else None,
            "triggered": alarm["state"].get("triggered") if alarm else False,
            "leak": water["state"].get("leak") if water else False,
        },
        "rooms": per_room,
    }
