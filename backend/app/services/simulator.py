import datetime as dt
import logging
import random
import threading
import time

from .. import config, db
from . import automations, climate, devices, energy

log = logging.getLogger("smarthome.simulator")


def _approach(value: float, target: float, step: float) -> float:
    if abs(target - value) <= step:
        return target
    return value + step if target > value else value - step


def _tick_device(d: dict, events: list) -> dict:
    s = d["state"]
    t = d["type"]
    ch = {}
    if t == "thermostat":
        current, target, mode = s.get("current", 21.0), s.get("target", 22.0), s.get("mode", "auto")
        if mode == "off":
            new = _approach(current, 19.5, 0.05)
        elif mode == "heat":
            new = current + 0.15 if current < target else _approach(current, target - 0.6, 0.03)
        elif mode == "cool":
            new = current - 0.15 if current > target else _approach(current, target + 0.6, 0.03)
        else:
            new = _approach(current, target, 0.12)
        new = round(new + random.uniform(-0.02, 0.02), 1)
        if new != current:
            ch["current"] = new
        humidity = int(min(70, max(30, s.get("humidity", 45) + random.choice((-1, 0, 0, 0, 1)))))
        if humidity != s.get("humidity"):
            ch["humidity"] = humidity
    elif t == "kettle":
        temp = s.get("temperature", 22)
        if s.get("on"):
            temp = min(s.get("target", 100), temp + 7)
            ch["temperature"] = temp
            if temp >= s.get("target", 100):
                ch["on"] = False
                events.append((f"{d['name']}: вода нагрета до {temp} °C", "success", d["id"]))
        elif temp > 22:
            ch["temperature"] = max(22, temp - 1)
    elif t == "washer":
        if s.get("status") == "running":
            remaining = max(0, s.get("remaining", 0) - 1)
            ch["remaining"] = remaining
            if remaining == 0:
                ch["status"] = "done"
                events.append((f"{d['name']}: программа «{s.get('program')}» завершена", "success", d["id"]))
    elif t == "vacuum":
        status, battery, progress = s.get("status"), s.get("battery", 100), s.get("progress", 0)
        if status == "cleaning":
            progress = min(100, progress + 4)
            battery = max(0, battery - 2)
            ch.update({"progress": progress, "battery": battery})
            if progress >= 100:
                ch["status"] = "returning"
                events.append((f"{d['name']}: уборка завершена, возвращается на базу", "success", d["id"]))
            elif battery <= 10:
                ch["status"] = "returning"
                events.append((f"{d['name']}: низкий заряд, возвращается на базу", "warning", d["id"]))
        elif status == "returning":
            ch["status"] = "docked"
        elif status == "docked" and battery < 100:
            ch["battery"] = min(100, battery + 5)
    elif t == "purifier":
        aqi = s.get("aqi", 40)
        if s.get("on"):
            floor = {"turbo": 6, "night": 18}.get(s.get("mode"), 12)
            aqi = max(floor, aqi - random.randint(1, 3 if s.get("mode") == "turbo" else 2))
        else:
            aqi = min(85, aqi + random.choice((0, 0, 1)))
        if aqi != s.get("aqi"):
            ch["aqi"] = aqi
    elif t == "water":
        if s.get("leak") and s.get("valve_open"):
            ch["valve_open"] = False
            events.append(("Обнаружена протечка — подача воды перекрыта автоматически", "danger", d["id"]))
    return ch


_last = {"tick": 0.0, "climate": 0.0}


def tick() -> None:
    events = []
    now = time.monotonic()
    elapsed = min(60.0, now - _last["tick"]) if _last["tick"] else config.SIMULATOR_INTERVAL
    _last["tick"] = now
    with devices.LOCK, db.transaction() as conn:
        items = devices.list_devices(conn=conn)
        energy.record(items, elapsed, conn)
        if now - _last["climate"] >= 60 or not _last["climate"]:
            _last["climate"] = now
            climate.record(items, conn)
        lock_open = any(d["type"] == "lock" and not d["state"].get("locked", True) for d in items)
        for d in items:
            if not d["is_online"]:
                continue
            changes = _tick_device(d, events)
            if d["type"] == "alarm" and d["state"].get("mode") == "away" and lock_open and not d["state"].get("triggered"):
                changes["triggered"] = True
                events.append(("Тревога! Входная дверь открыта при включённой охране", "danger", d["id"]))
            if changes:
                devices.write_state(d["id"], changes, conn)
        for message, kind, device_id in events:
            devices.log_event(message, kind, "system", None, device_id, conn)
    automations.run_due(dt.datetime.now())


class Simulator:
    def __init__(self) -> None:
        self._stop = threading.Event()
        self._thread = None

    def start(self) -> None:
        if not config.SIMULATOR_ENABLED or self._thread:
            return
        self._thread = threading.Thread(target=self._loop, name="smarthome-simulator", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def _loop(self) -> None:
        while not self._stop.wait(config.SIMULATOR_INTERVAL):
            try:
                tick()
            except Exception:
                log.exception("Ошибка симулятора")


simulator = Simulator()
