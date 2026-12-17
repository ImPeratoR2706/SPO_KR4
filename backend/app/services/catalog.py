import copy
import re
from typing import Any

TYPE_LABELS = {
    "light": "Освещение",
    "thermostat": "Климат",
    "curtains": "Шторы",
    "vacuum": "Робот-пылесос",
    "lock": "Умный замок",
    "alarm": "Сигнализация",
    "kettle": "Умный чайник",
    "washer": "Стиральная машина",
    "purifier": "Очиститель воздуха",
    "tv": "Телевизор",
    "speaker": "Умная колонка",
    "socket": "Умная розетка",
    "water": "Водоснабжение",
}

THERMOSTAT_MODES = {"auto": "Авто", "heat": "Обогрев", "cool": "Охлаждение", "off": "Выключен"}
ALARM_MODES = {"off": "Снята", "home": "Я дома", "away": "Нет дома"}
PURIFIER_MODES = {"auto": "Авто", "night": "Ночной", "turbo": "Турбо"}
VACUUM_STATUSES = {"docked": "На базе", "cleaning": "Уборка", "paused": "Пауза", "returning": "Возвращается"}
WASHER_STATUSES = {"idle": "Ожидание", "running": "Стирка", "paused": "Пауза", "done": "Готово"}
TV_SOURCES = ["Smart TV", "Кинотеатр", "HDMI 1", "HDMI 2", "YouTube"]
STATIONS = ["Lo-Fi Beats", "Jazz FM", "Party Hits", "Classic Rock", "Nature Sounds"]
WASHER_PROGRAMS = {"Хлопок": 90, "Синтетика": 60, "Быстрая 30'": 30, "Деликатная": 45, "Полоскание": 20}
KETTLE_TARGETS = [40, 60, 70, 80, 90, 100]

DEFAULT_STATE = {
    "light": {"on": False, "brightness": 80, "color_temp": 4000},
    "thermostat": {"current": 21.5, "target": 22.0, "mode": "auto", "humidity": 45},
    "curtains": {"position": 0},
    "vacuum": {"status": "docked", "battery": 100, "progress": 0},
    "lock": {"locked": True},
    "alarm": {"mode": "off", "triggered": False},
    "kettle": {"on": False, "temperature": 22, "target": 100},
    "washer": {"status": "idle", "program": "Хлопок", "remaining": 0},
    "purifier": {"on": False, "mode": "auto", "aqi": 40},
    "tv": {"on": False, "volume": 25, "source": "Smart TV"},
    "speaker": {"playing": False, "volume": 40, "station": STATIONS[0]},
    "socket": {"on": False},
    "water": {"valve_open": True, "leak": False},
}

HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")


class StateError(ValueError):
    pass


def default_state(device_type: str, rgb: bool = False) -> dict:
    state = copy.deepcopy(DEFAULT_STATE[device_type])
    if device_type == "light" and rgb:
        state["rgb"] = True
        state["color"] = "#7c5cff"
    return state


def _bool(value: Any, field: str) -> bool:
    if isinstance(value, bool):
        return value
    raise StateError(f"Параметр «{field}» должен быть true или false")


def _int(value: Any, low: int, high: int, field: str) -> int:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise StateError(f"Параметр «{field}» должен быть числом")
    number = int(round(value))
    if number < low or number > high:
        raise StateError(f"Параметр «{field}» должен быть от {low} до {high}")
    return number


def _choice(value: Any, options, field: str) -> Any:
    if value not in options:
        raise StateError(f"Недопустимое значение «{value}» для параметра «{field}»")
    return value


def normalize(device_type: str, current: dict, patch: dict) -> dict:
    if not isinstance(patch, dict) or not patch:
        raise StateError("Не переданы параметры для изменения")
    handler = _NORMALIZERS.get(device_type)
    if handler is None:
        raise StateError(f"Неизвестный тип устройства: {device_type}")
    changes = handler(current, patch)
    return {key: value for key, value in changes.items() if current.get(key) != value}


def _reject_unknown(patch: dict, allowed: set, device_type: str) -> None:
    for key in patch:
        if key not in allowed:
            raise StateError(f"Параметр «{key}» не поддерживается устройством «{TYPE_LABELS[device_type]}»")


def _light(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"on", "brightness", "color_temp", "color"}, "light")
    out = {}
    if "on" in patch:
        out["on"] = _bool(patch["on"], "on")
    if "brightness" in patch:
        out["brightness"] = _int(patch["brightness"], 1, 100, "яркость")
    if "color_temp" in patch:
        out["color_temp"] = _int(patch["color_temp"], 2200, 6500, "цветовая температура")
    if "color" in patch and current.get("rgb"):
        color = patch["color"]
        if not isinstance(color, str) or not HEX_COLOR.match(color):
            raise StateError("Цвет должен быть в формате #RRGGBB")
        out["color"] = color.lower()
    return out


def _thermostat(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"target", "mode"}, "thermostat")
    out = {}
    if "target" in patch:
        value = patch["target"]
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise StateError("Температура должна быть числом")
        if value < 5 or value > 35:
            raise StateError("Температура должна быть от 5 до 35 °C")
        out["target"] = round(value * 2) / 2
    if "mode" in patch:
        out["mode"] = _choice(patch["mode"], THERMOSTAT_MODES, "режим")
    return out


def _curtains(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"position"}, "curtains")
    return {"position": _int(patch["position"], 0, 100, "положение")}


def _vacuum(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"status"}, "vacuum")
    status = _choice(patch["status"], VACUUM_STATUSES, "статус")
    out = {}
    if status == "cleaning":
        if current.get("battery", 100) < 15:
            raise StateError("Низкий заряд батареи пылесоса — дождитесь зарядки")
        if current.get("status") in ("docked", "returning"):
            out["progress"] = 0
        out["status"] = "cleaning"
    elif status == "paused":
        if current.get("status") != "cleaning":
            raise StateError("Пауза возможна только во время уборки")
        out["status"] = "paused"
    else:
        out["status"] = "docked" if current.get("status") == "docked" else "returning"
    return out


def _lock(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"locked"}, "lock")
    return {"locked": _bool(patch["locked"], "locked")}


def _alarm(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"mode", "triggered"}, "alarm")
    out = {}
    if "mode" in patch:
        out["mode"] = _choice(patch["mode"], ALARM_MODES, "режим охраны")
        if out["mode"] == "off":
            out["triggered"] = False
    if "triggered" in patch:
        out["triggered"] = _bool(patch["triggered"], "triggered")
    return out


def _kettle(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"on", "target"}, "kettle")
    out = {}
    if "target" in patch:
        out["target"] = _choice(patch["target"], KETTLE_TARGETS, "температура нагрева")
    if "on" in patch:
        out["on"] = _bool(patch["on"], "on")
    return out


def _washer(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"status", "program"}, "washer")
    out = {}
    running = current.get("status") in ("running", "paused")
    if "program" in patch:
        program = _choice(patch["program"], WASHER_PROGRAMS, "программа")
        if running and program != current.get("program"):
            raise StateError("Нельзя сменить программу во время стирки")
        out["program"] = program
    if "status" in patch:
        status = _choice(patch["status"], ("running", "paused", "idle"), "статус")
        if status == "running":
            if current.get("status") != "paused":
                program = out.get("program", current.get("program", "Хлопок"))
                out["remaining"] = WASHER_PROGRAMS[program]
            out["status"] = "running"
        elif status == "paused":
            if current.get("status") != "running":
                raise StateError("Пауза возможна только во время стирки")
            out["status"] = "paused"
        else:
            out["status"] = "idle"
            out["remaining"] = 0
    return out


def _purifier(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"on", "mode"}, "purifier")
    out = {}
    if "on" in patch:
        out["on"] = _bool(patch["on"], "on")
    if "mode" in patch:
        out["mode"] = _choice(patch["mode"], PURIFIER_MODES, "режим")
    return out


def _tv(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"on", "volume", "source"}, "tv")
    out = {}
    if "on" in patch:
        out["on"] = _bool(patch["on"], "on")
    if "volume" in patch:
        out["volume"] = _int(patch["volume"], 0, 100, "громкость")
    if "source" in patch:
        out["source"] = _choice(patch["source"], TV_SOURCES, "источник")
    return out


def _speaker(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"playing", "volume", "station"}, "speaker")
    out = {}
    if "playing" in patch:
        out["playing"] = _bool(patch["playing"], "playing")
    if "volume" in patch:
        out["volume"] = _int(patch["volume"], 0, 100, "громкость")
    if "station" in patch:
        out["station"] = _choice(patch["station"], STATIONS, "станция")
    return out


def _socket(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"on"}, "socket")
    return {"on": _bool(patch["on"], "on")}


def _water(current: dict, patch: dict) -> dict:
    _reject_unknown(patch, {"valve_open", "leak"}, "water")
    out = {}
    if "leak" in patch:
        out["leak"] = _bool(patch["leak"], "leak")
    if "valve_open" in patch:
        valve = _bool(patch["valve_open"], "valve_open")
        leak = out.get("leak", current.get("leak", False))
        if valve and leak:
            raise StateError("Нельзя открыть кран, пока не устранена протечка")
        out["valve_open"] = valve
    return out


_NORMALIZERS = {
    "light": _light,
    "thermostat": _thermostat,
    "curtains": _curtains,
    "vacuum": _vacuum,
    "lock": _lock,
    "alarm": _alarm,
    "kettle": _kettle,
    "washer": _washer,
    "purifier": _purifier,
    "tv": _tv,
    "speaker": _speaker,
    "socket": _socket,
    "water": _water,
}


def is_active(device: dict) -> bool:
    s = device["state"]
    t = device["type"]
    if t == "light":
        return bool(s.get("on"))
    if t == "thermostat":
        return s.get("mode") != "off"
    if t == "curtains":
        return s.get("position", 0) > 0
    if t == "vacuum":
        return s.get("status") in ("cleaning", "returning")
    if t == "lock":
        return not s.get("locked", True)
    if t == "alarm":
        return s.get("mode") != "off"
    if t == "kettle":
        return bool(s.get("on"))
    if t == "washer":
        return s.get("status") == "running"
    if t in ("purifier", "tv", "socket"):
        return bool(s.get("on"))
    if t == "speaker":
        return bool(s.get("playing"))
    if t == "water":
        return bool(s.get("valve_open"))
    return False


def power(device: dict) -> float:
    if not device.get("is_online", True):
        return 0.0
    s = device["state"]
    t = device["type"]
    watts = float(device.get("power_w", 0))
    if t == "light":
        return watts * s.get("brightness", 100) / 100 if s.get("on") else 0.0
    if t == "thermostat":
        if s.get("mode") == "off":
            return 0.0
        gap = s.get("target", 0) - s.get("current", 0)
        mode = s.get("mode")
        working = (mode == "heat" and gap > 0.2) or (mode == "cool" and gap < -0.2) or (mode == "auto" and abs(gap) > 0.2)
        return watts if working else watts * 0.03
    if t == "vacuum":
        if s.get("status") == "cleaning":
            return watts
        if s.get("status") == "docked" and s.get("battery", 100) < 100:
            return watts * 0.6
        return 0.0
    if t == "kettle":
        return watts if s.get("on") else 0.0
    if t == "washer":
        return watts if s.get("status") == "running" else 0.0
    if t == "purifier":
        if not s.get("on"):
            return 0.0
        return watts * {"turbo": 1.6, "night": 0.4}.get(s.get("mode"), 1.0)
    if t in ("tv", "socket"):
        return watts if s.get("on") else watts * 0.01
    if t == "speaker":
        return watts if s.get("playing") else 2.0
    if t in ("lock", "alarm", "water"):
        return watts
    return 0.0


def describe(device_type: str, changes: dict, state: dict) -> str:
    parts = []
    c = changes
    if device_type == "light":
        if "on" in c:
            parts.append(f"включено, яркость {state.get('brightness', 100)}%" if c["on"] else "выключено")
        elif "brightness" in c:
            parts.append(f"яркость {c['brightness']}%")
        if "color" in c:
            parts.append(f"цвет {c['color']}")
        if "color_temp" in c:
            parts.append(f"цветовая температура {c['color_temp']} K")
    elif device_type == "thermostat":
        if "target" in c:
            parts.append(f"целевая температура {c['target']:g} °C")
        if "mode" in c:
            parts.append(f"режим «{THERMOSTAT_MODES[c['mode']]}»")
    elif device_type == "curtains":
        pos = c.get("position", state.get("position", 0))
        parts.append("открыты" if pos == 100 else "закрыты" if pos == 0 else f"открыты на {pos}%")
    elif device_type == "vacuum":
        status = c.get("status")
        if status:
            parts.append({"cleaning": "уборка запущена", "paused": "пауза", "returning": "возвращается на базу",
                          "docked": "на базе"}[status])
    elif device_type == "lock":
        parts.append("дверь заперта" if c.get("locked") else "дверь открыта")
    elif device_type == "alarm":
        if "mode" in c:
            parts.append(f"режим охраны «{ALARM_MODES[c['mode']]}»")
        elif "triggered" in c:
            parts.append("тревога!" if c["triggered"] else "тревога сброшена")
    elif device_type == "kettle":
        if "on" in c:
            parts.append(f"нагрев до {state.get('target', 100)} °C" if c["on"] else "выключен")
        elif "target" in c:
            parts.append(f"температура нагрева {c['target']} °C")
    elif device_type == "washer":
        status = c.get("status")
        if status == "running":
            parts.append(f"стирка «{state.get('program')}», {state.get('remaining')} мин")
        elif status == "paused":
            parts.append("пауза")
        elif status == "idle":
            parts.append("остановлена")
        elif "program" in c:
            parts.append(f"выбрана программа «{c['program']}»")
    elif device_type == "purifier":
        if "on" in c:
            parts.append(f"включён ({PURIFIER_MODES[state.get('mode', 'auto')]})" if c["on"] else "выключен")
        elif "mode" in c:
            parts.append(f"режим «{PURIFIER_MODES[c['mode']]}»")
    elif device_type == "tv":
        if "on" in c:
            parts.append("включён" if c["on"] else "выключен")
        if "source" in c:
            parts.append(f"источник «{c['source']}»")
        if "volume" in c:
            parts.append(f"громкость {c['volume']}")
    elif device_type == "speaker":
        if "playing" in c:
            parts.append(f"играет «{state.get('station')}»" if c["playing"] else "пауза")
        elif "station" in c:
            parts.append(f"станция «{c['station']}»")
        if "volume" in c:
            parts.append(f"громкость {c['volume']}")
    elif device_type == "socket":
        parts.append("включена" if c.get("on") else "выключена")
    elif device_type == "water":
        if "leak" in c:
            parts.append("сработал датчик протечки (тест)" if c["leak"] else "протечка устранена")
        if "valve_open" in c:
            parts.append("кран открыт" if c["valve_open"] else "кран перекрыт")
    return ", ".join(parts) or "параметры изменены"


def event_kind(device_type: str, changes: dict) -> str:
    if device_type == "water" and changes.get("leak"):
        return "danger"
    if device_type == "alarm" and changes.get("triggered"):
        return "danger"
    if device_type == "lock" and changes.get("locked") is False:
        return "warning"
    return "info"


def meta() -> dict:
    return {
        "types": TYPE_LABELS,
        "thermostat_modes": THERMOSTAT_MODES,
        "alarm_modes": ALARM_MODES,
        "purifier_modes": PURIFIER_MODES,
        "vacuum_statuses": VACUUM_STATUSES,
        "washer_statuses": WASHER_STATUSES,
        "tv_sources": TV_SOURCES,
        "stations": STATIONS,
        "washer_programs": WASHER_PROGRAMS,
        "kettle_targets": KETTLE_TARGETS,
    }
