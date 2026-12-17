import copy
import math

from .. import db
from . import catalog, devices


def circadian_kelvin(hour: float) -> int:
    points = [(0, 2200), (5, 2200), (7, 4000), (12, 5600), (16, 5400), (20, 2800), (24, 2200)]
    for (h1, k1), (h2, k2) in zip(points, points[1:]):
        if h1 <= hour <= h2:
            ratio = (hour - h1) / (h2 - h1) if h2 > h1 else 0
            return int(round(k1 + (k2 - k1) * ratio, -1))
    return 2200


def phase(hour: float) -> str:
    if hour < 5:
        return "Ночь"
    if hour < 7:
        return "Рассвет"
    if hour < 12:
        return "Утро"
    if hour < 17:
        return "День"
    if hour < 20.5:
        return "Вечер"
    if hour < 22:
        return "Закат"
    return "Ночь"


def outside_temperature(hour: float) -> float:
    return round(1.5 + 4.5 * math.sin((hour - 9) / 24 * 2 * math.pi), 1)


def _hours(run_at: str) -> float:
    hh, mm = run_at.split(":")
    return int(hh) + int(mm) / 60


def _matches(target: dict, device: dict) -> bool:
    if "id" in target and device["id"] != target["id"]:
        return False
    if target.get("type") and device["type"] != target["type"]:
        return False
    room = target.get("room", "*")
    if room not in (None, "*") and device["room"] != room:
        return False
    if target.get("name") and device["name"] != target["name"]:
        return False
    return True


def simulate(hour: float) -> dict:
    hour = max(0.0, min(24.0, hour))
    items = devices.list_devices()
    autos = db.fetch_all(
        "SELECT id, name, run_at, target, state FROM automations WHERE enabled ORDER BY run_at, id"
    )
    states = {d["id"]: copy.deepcopy(d["state"]) for d in items}
    for d in items:
        if d["type"] == "vacuum":
            states[d["id"]].update({"status": "docked", "battery": 100, "progress": 0})
        elif d["type"] == "washer":
            states[d["id"]].update({"status": "idle", "remaining": 0})
        elif d["type"] == "water":
            states[d["id"]].update({"leak": False, "valve_open": True})
        elif d["type"] == "alarm":
            states[d["id"]]["triggered"] = False

    def apply(auto: dict) -> None:
        for d in items:
            if not _matches(auto["target"], d):
                continue
            try:
                states[d["id"]].update(catalog.normalize(d["type"], states[d["id"]], auto["state"]))
            except catalog.StateError:
                pass

    for auto in autos:
        apply(auto)
    for d in items:
        if d["type"] == "vacuum":
            states[d["id"]].update({"status": "docked", "battery": 100, "progress": 0})
        if d["type"] == "kettle":
            states[d["id"]]["on"] = False
    fired = []
    for auto in autos:
        if _hours(auto["run_at"]) <= hour:
            apply(auto)
            fired.append(auto)

    kelvin = circadian_kelvin(hour)
    result = []
    for d in items:
        s = states[d["id"]]
        if d["type"] == "light" and s.get("on"):
            s["color_temp"] = kelvin
        elif d["type"] == "thermostat" and s.get("mode") != "off":
            s["current"] = s.get("target", s.get("current"))
        elif d["type"] == "vacuum":
            starts = [_hours(a["run_at"]) for a in fired if _matches(a["target"], d) and a["state"].get("status") == "cleaning"]
            if starts and hour - starts[-1] < 1:
                progress = int((hour - starts[-1]) * 100)
                s.update({"status": "cleaning", "progress": progress, "battery": max(20, 100 - progress // 2)})
            else:
                s.update({"status": "docked", "progress": 0, "battery": 100})
        elif d["type"] == "kettle":
            starts = [_hours(a["run_at"]) for a in fired if _matches(a["target"], d) and a["state"].get("on")]
            if starts and hour - starts[-1] < 0.12:
                s.update({"on": True, "temperature": min(100, int(24 + (hour - starts[-1]) / 0.12 * 76))})
            else:
                s.update({"on": False})
        copy_device = dict(d)
        copy_device["state"] = s
        result.append(devices.decorate(copy_device))

    upcoming = [a for a in autos if _hours(a["run_at"]) > hour]
    return {
        "hour": round(hour, 2),
        "phase": phase(hour),
        "kelvin": kelvin,
        "outside_temp": outside_temperature(hour),
        "power": round(sum(d["power"] for d in result), 1),
        "devices": result,
        "fired": [{"time": a["run_at"], "name": a["name"]} for a in fired[-5:]][::-1],
        "next": {"time": upcoming[0]["run_at"], "name": upcoming[0]["name"]} if upcoming else None,
        "markers": [{"time": a["run_at"], "hour": round(_hours(a["run_at"]), 3), "name": a["name"]} for a in autos],
    }
