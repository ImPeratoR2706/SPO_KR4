import re
from typing import Optional

from .. import db
from . import catalog, devices, energy, scenes

TYPE_WORDS = [
    ("curtains", ["штор", "жалюзи", "занавес"]),
    ("vacuum", ["пылесос", "уборк", "убери", "убрать", "пропылесос"]),
    ("lock", ["двер", "замок", "запри", "отопри", "заблокир", "разблокир"]),
    ("alarm", ["сигнализац", "охран"]),
    ("kettle", ["чайник", "вскипят", "вскипяти", "кипят"]),
    ("washer", ["стирк", "стиральн", "постира"]),
    ("purifier", ["очистител", "воздух", "очистк"]),
    ("tv", ["телевизор", "телик", "=тв", "=tv"]),
    ("speaker", ["музык", "колонк", "песн", "радио", "плейлист", "трек", "джаз", "=рок", "=lofi", "лофай"]),
    ("socket", ["розетк", "компьютер"]),
    ("water", ["=вода", "=воду", "=воды", "водоснабж", "кран", "протечк"]),
    ("light", ["свет", "ламп", "люстр", "подсвет", "ночник", "освещ", "торшер", "=бра", "=led", "ярк"]),
    ("thermostat", ["температур", "градус", "отоплен", "климат", "обогрев", "кондиционер", "термостат", "теплее",
                    "холоднее", "прохладн", "жарк", "тепло", "холодно", "замерз", "душно", "=пол", "=пола", "=полу"]),
]

VERB_ON = ["включ", "зажги", "зажеч", "запуст", "открой", "откро", "открыть", "подними", "подня", "начни", "начать",
           "старт", "отопри", "разблокир", "вскипят", "вскипяти", "играй", "сыграй", "поставь музык", "продолж", "убери",
           "пропылесос", "постира", "активир"]
VERB_OFF = ["выключ", "погас", "потуш", "закрой", "закро", "закрыть", "останов", "стоп", "запри", "заблокир", "опусти",
            "перекрой", "перекры", "отключ", "пауз", "хватит", "выруби", "сними", "сня", "отмен", "верни", "домой"]
UP_WORDS = ["прибав", "увелич", "ярче", "теплее", "громче", "повыс", "добав", "сильнее", "выше"]
DOWN_WORDS = ["убав", "уменьш", "темнее", "приглуш", "холоднее", "тише", "пониз", "слабее", "ниже"]
QUESTION_WORDS = ["какая", "какой", "какие", "сколько", "статус", "состояни", "что включено", "что работает", "что горит",
                  "расскажи", "доложи", "отчет", "отчёт", " ли "]

COLORS = {
    "красн": "#ff3b3b", "оранжев": "#ff8a2a", "желт": "#ffd23f", "зелен": "#2ed36a", "голуб": "#3fc8ff",
    "син": "#3b5bff", "фиолетов": "#7c5cff", "розов": "#ff4fa8", "бирюз": "#22d3ee", "бел": "#ffffff",
}

SCENE_ALIASES = {
    "доброе утро": ["доброе утро", "утренний режим", "режим утро", "сценарий утро", "я проснулся", "я проснулась"],
    "ухожу из дома": ["ухожу", "я ушел", "я ушла", "уходим", "никого нет", "режим ухода"],
    "кино": ["кино", "фильм", "киносеанс"],
    "вечеринка": ["вечеринк", "пати", "праздник", "тусовк"],
    "я дома": ["я дома", "я пришел", "я пришла", "я вернулся", "я вернулась", "мы дома", "мы пришли"],
    "спокойной ночи": ["спокойной ночи", "иду спать", "ложусь спать", "пора спать", "отбой", "ночной режим", "сплю"],
}

ROOM_EXTRA = {
    "hallway": ["коридор", "вход"],
    "bathroom": ["душ", "санузел"],
    "living": ["зал"],
    "office": ["рабочем", "рабочий"],
}

ALL_WORDS = ["везде", "весь дом", "всем доме", "всём доме", "во всем", "во всём", "по всему", "всех комнат", "весь свет",
             "все лампы", "всё", "все "]

GENERIC_NAME_TOKENS = {
    "свет", "климат", "шторы", "умный", "умная", "умное", "в", "на", "для", "робот", "входная", "дверь", "компьютера",
    "гостиной", "кухне", "спальне", "кабинете", "прихожей", "ванной", "воздуха",
}

EXAMPLES = [
    "Включи свет на кухне",
    "Сделай в спальне 22 градуса",
    "Яркость в гостиной 40%",
    "Подсветку сделай фиолетовой",
    "Закрой шторы и выключи телевизор",
    "Запусти уборку",
    "Включи кино",
    "Какая температура в доме?",
    "Сколько потребляет дом?",
    "Что сейчас включено?",
    "Запри дверь и включи охрану",
    "Спокойной ночи",
]


def normalize(text: str) -> str:
    text = text.lower().replace("ё", "е")
    text = re.sub(r"[«»\"!…]", " ", text).replace("?", " ? ")
    text = re.sub(r"\s+", " ", text)
    return f" {text.strip()} "


def _words(text: str) -> list:
    return re.findall(r"[a-zа-я0-9]+", text)


def _has_stem(text: str, stems: list) -> bool:
    words = _words(text)
    for stem in stems:
        if stem.startswith("="):
            if stem[1:] in words:
                return True
        elif " " in stem:
            if stem in text:
                return True
        elif any(w.startswith(stem) for w in words):
            return True
    return False


def _number(text: str) -> Optional[float]:
    match = re.search(r"(\d+(?:[.,]\d+)?)", text)
    if match:
        return float(match.group(1).replace(",", "."))
    if _has_stem(text, ["наполовин", "половин"]):
        return 50.0
    if _has_stem(text, ["полностью", "максимум", "максимальн", "на полную"]):
        return 100.0
    if _has_stem(text, ["минимум", "минимальн", "чуть-чуть"]):
        return 10.0
    return None


def _detect_type(text: str) -> Optional[str]:
    light_hint = _has_stem(text, ["свет", "ламп", "люстр", "подсвет", "ночник", "освещ", "торшер", "=led", "ярк"])
    for device_type, stems in TYPE_WORDS:
        if device_type == "thermostat" and light_hint:
            continue
        if device_type == "light" and _has_stem(text, ["теплый пол", "теплого пола"]):
            continue
        if _has_stem(text, stems):
            return device_type
    return None


def _room_stems(rooms: list) -> dict:
    out = {}
    for r in rooms:
        stems = []
        for w in _words(r["name"].lower().replace("ё", "е")):
            stems.append(w[:4] if len(w) >= 5 else f"={w}")
        stems += ROOM_EXTRA.get(r["slug"], [])
        out[r["slug"]] = stems
    return out


def _detect_room(text: str, rooms: list) -> Optional[str]:
    for slug, stems in _room_stems(rooms).items():
        if _has_stem(text, stems):
            return slug
    if any(w in text for w in ALL_WORDS):
        return "*"
    return None


def _detect_scene(text: str, scene_list: list) -> Optional[dict]:
    for scene in scene_list:
        name = scene["name"].lower().replace("ё", "е")
        aliases = SCENE_ALIASES.get(name, []) + [name]
        if any(a in text for a in aliases):
            return scene
    return None


def _name_matches(device: dict, text: str) -> int:
    words = _words(text)
    score = 0
    for token in _words(device["name"].lower().replace("ё", "е")):
        if token in GENERIC_NAME_TOKENS:
            continue
        stem = token if len(token) <= 4 else token[: max(4, min(len(token) - 1, 6))]
        if any(w == stem or (len(stem) >= 4 and w.startswith(stem)) for w in words):
            score += 1
    return score


def _intent(text: str) -> Optional[str]:
    if _has_stem(text, VERB_OFF):
        return "off"
    if _has_stem(text, VERB_ON):
        return "on"
    if _has_stem(text, UP_WORDS):
        return "up"
    if _has_stem(text, DOWN_WORDS):
        return "down"
    if _has_stem(text, ["сделай", "установ", "постав", "выстав", "измени", "переключ", "режим", "поменяй", "задай"]):
        return "set"
    return None


def _is_question(text: str) -> bool:
    return any(q in text for q in QUESTION_WORDS) or "?" in text


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _patch(device_type: str, intent: Optional[str], text: str, sample: dict) -> tuple:
    number = _number(text)
    s = sample["state"]
    if device_type == "light":
        for stem, color in COLORS.items():
            if _has_stem(text, [stem]) and sample["state"].get("rgb"):
                return {"on": True, "color": color}, "сменил цвет"
        if _has_stem(text, ["теплый", "теплым", "теплее", "желтоват", "уютн"]) and intent != "off":
            return {"on": True, "color_temp": 2700}, "включил тёплый свет"
        if _has_stem(text, ["холодный", "холодным", "холоднее", "дневной", "белый свет"]) and intent != "off":
            return {"on": True, "color_temp": 6000}, "включил холодный свет"
        if intent == "off":
            return {"on": False}, "выключил"
        if intent == "up":
            return {"on": True, "brightness": int(_clamp((s.get("brightness", 50) if s.get("on") else 0) + 20, 1, 100))}, "сделал ярче"
        if intent == "down":
            return {"on": True, "brightness": int(_clamp(s.get("brightness", 50) - 20, 1, 100))}, "приглушил"
        if number is not None:
            return {"on": True, "brightness": int(_clamp(number, 1, 100))}, f"установил яркость {int(_clamp(number, 1, 100))}%"
        return {"on": True}, "включил"
    if device_type == "thermostat":
        if _has_stem(text, ["кондиционер", "охлажд", "прохладн"]) and intent != "off":
            patch = {"mode": "cool"}
            if number is not None:
                patch["target"] = _clamp(number, 10, 30)
            return patch, "включил охлаждение"
        if _has_stem(text, ["обогрев", "отоплен"]) and intent in ("on", "set", None):
            return {"mode": "heat"}, "включил обогрев"
        if intent == "off" and number is None:
            return {"mode": "off"}, "выключил климат"
        small = number if number is not None and number < 6 else 1
        if _has_stem(text, ["холодно", "замерз", "мерзн"]):
            return {"target": _clamp(s.get("target", 22) + 1, 10, 30), "mode": "auto"}, "сделал теплее"
        if _has_stem(text, ["жарко", "душно", "жарк"]):
            return {"target": _clamp(s.get("target", 22) - 1, 10, 30), "mode": "auto"}, "сделал прохладнее"
        if intent == "up" or _has_stem(text, ["теплее"]):
            return {"target": _clamp(s.get("target", 22) + small, 10, 30)}, "сделал теплее"
        if intent == "down" or _has_stem(text, ["холоднее"]):
            return {"target": _clamp(s.get("target", 22) - small, 10, 30)}, "сделал прохладнее"
        if number is not None:
            patch = {"target": _clamp(number, 10, 30)}
            if s.get("mode") == "off":
                patch["mode"] = "auto"
            return patch, f"установил {number:g}°".replace(".", ",")
        if intent == "on":
            return {"mode": "auto"}, "включил климат"
        return None, ""
    if device_type == "curtains":
        if intent == "off":
            return {"position": 0}, "закрыл"
        if number is not None:
            return {"position": int(_clamp(round(number / 5) * 5, 0, 100))}, f"открыл на {int(_clamp(number, 0, 100))}%"
        if intent in ("on", "set", "up", None):
            return {"position": 100}, "открыл"
        if intent == "down":
            return {"position": max(0, s.get("position", 0) - 30)}, "прикрыл"
    if device_type == "vacuum":
        if _has_stem(text, ["пауз", "подожд"]):
            return {"status": "paused"}, "поставил на паузу"
        if intent == "off" or _has_stem(text, ["на базу", "домой", "зарядк"]):
            return {"status": "docked"}, "отправил на базу"
        return {"status": "cleaning"}, "запустил уборку"
    if device_type == "lock":
        if _has_stem(text, ["открой", "откро", "открыть", "отопри", "разблокир", "впусти"]):
            return {"locked": False}, "открыл дверь"
        return {"locked": True}, "запер дверь"
    if device_type == "alarm":
        if intent == "off":
            return {"mode": "off"}, "снял охрану"
        if _has_stem(text, ["я дома", "ночн", "дома"]):
            return {"mode": "home"}, "включил охрану в режиме «Я дома»"
        return {"mode": "away"}, "включил охрану"
    if device_type == "kettle":
        if intent == "off":
            return {"on": False}, "выключил"
        target = 100
        if number is not None:
            target = min(catalog.KETTLE_TARGETS, key=lambda t: abs(t - number))
        return {"on": True, "target": target}, f"поставил греться до {target}°"
    if device_type == "washer":
        if intent == "off":
            return {"status": "idle"}, "остановил стирку"
        if _has_stem(text, ["пауз"]):
            return {"status": "paused"}, "поставил стирку на паузу"
        program = None
        for name in catalog.WASHER_PROGRAMS:
            if _has_stem(text, [_words(name.lower())[0][:5]]):
                program = name
        patch = {"status": "running"}
        if program and s.get("status") not in ("running", "paused"):
            patch = {"program": program, "status": "running"}
        return patch, "запустил стирку" + (f" «{program}»" if program else "")
    if device_type == "purifier":
        if intent == "off":
            return {"on": False}, "выключил"
        if _has_stem(text, ["турбо", "максимум", "сильн"]):
            return {"on": True, "mode": "turbo"}, "включил турбо-режим"
        if _has_stem(text, ["ночн", "тих"]):
            return {"on": True, "mode": "night"}, "включил ночной режим"
        return {"on": True}, "включил"
    if device_type == "tv":
        if intent == "off":
            return {"on": False}, "выключил"
        if intent in ("up", "down") or _has_stem(text, ["громк"]):
            if number is not None:
                return {"on": True, "volume": int(_clamp(number, 0, 100))}, f"установил громкость {int(number)}"
            delta = 10 if intent == "up" else -10
            return {"volume": int(_clamp(s.get("volume", 25) + delta, 0, 100))}, "сделал громче" if delta > 0 else "сделал тише"
        if _has_stem(text, ["кино", "фильм"]):
            return {"on": True, "source": "Кинотеатр"}, "включил кинотеатр"
        if _has_stem(text, ["ютуб", "youtube"]):
            return {"on": True, "source": "YouTube"}, "включил YouTube"
        return {"on": True}, "включил"
    if device_type == "speaker":
        if intent == "off" or _has_stem(text, ["пауз"]):
            return {"playing": False}, "поставил на паузу"
        if intent in ("up", "down") or _has_stem(text, ["громк"]):
            if number is not None:
                return {"volume": int(_clamp(number, 0, 100))}, f"установил громкость {int(number)}"
            delta = 10 if intent == "up" else -10
            return {"volume": int(_clamp(s.get("volume", 40) + delta, 0, 100))}, "сделал громче" if delta > 0 else "сделал тише"
        for station in catalog.STATIONS:
            key = _words(station.lower())[0]
            if _has_stem(text, [key[:4]]) or (key == "lo" and _has_stem(text, ["лоу", "лофай", "lofi"])):
                return {"playing": True, "station": station}, f"включил «{station}»"
        if _has_stem(text, ["джаз"]):
            return {"playing": True, "station": "Jazz FM"}, "включил «Jazz FM»"
        if _has_stem(text, ["рок"]):
            return {"playing": True, "station": "Classic Rock"}, "включил «Classic Rock»"
        if _has_stem(text, ["природ", "спокойн", "релакс"]):
            return {"playing": True, "station": "Nature Sounds"}, "включил «Nature Sounds»"
        if _has_stem(text, ["следующ", "друг"]):
            stations = catalog.STATIONS
            idx = stations.index(s.get("station")) if s.get("station") in stations else 0
            nxt = stations[(idx + 1) % len(stations)]
            return {"playing": True, "station": nxt}, f"переключил на «{nxt}»"
        return {"playing": True}, "включил музыку"
    if device_type == "socket":
        if intent == "off":
            return {"on": False}, "выключил"
        return {"on": True}, "включил"
    if device_type == "water":
        if _has_stem(text, ["протечк"]) and _has_stem(text, ["устран", "сброс", "убери", "все хорошо", "починил"]):
            return {"leak": False}, "сбросил тревогу протечки"
        if intent == "off" or _has_stem(text, ["перекр"]):
            return {"valve_open": False}, "перекрыл воду"
        return {"valve_open": True}, "открыл воду"
    return None, ""


def _fmt(value: float) -> str:
    return f"{value:.1f}".replace(".", ",")


def _answer_question(text: str, room: Optional[str], all_devices: list, rooms: list) -> Optional[str]:
    in_room = [d for d in all_devices if room in (None, "*") or d["room"] == room]
    room_name = next((r["name"] for r in rooms if r["slug"] == room), None)
    if _has_stem(text, ["влажн"]):
        th = [d for d in in_room if d["type"] == "thermostat"]
        if not th:
            return "В этой комнате нет датчика влажности."
        return "Влажность: " + ", ".join(f"{d['room_name']} — {d['state'].get('humidity')}%" for d in th) + "."
    if _has_stem(text, ["температур", "градус", "тепло", "холодно", "жарко"]):
        th = [d for d in in_room if d["type"] == "thermostat"]
        if not th:
            return "В этой комнате нет датчика температуры."
        if room_name:
            d = th[0]
            return f"{room_name}: сейчас {_fmt(d['state']['current'])}°, поддерживаю {_fmt(d['state']['target'])}°."
        air = [d for d in th if d["name"] != "Тёплый пол"] or th
        avg = sum(d["state"]["current"] for d in air) / len(air)
        parts = ", ".join(f"{d['room_name'].lower()} {_fmt(d['state']['current'])}°" for d in air)
        return f"В среднем по дому {_fmt(avg)}°: {parts}."
    if _has_stem(text, ["потребля", "расход", "энерги", "электричеств", "киловат", "счет", "счёт", "мощност"]):
        s = energy.summary("day")
        return (f"Сейчас дом потребляет {_fmt(s['power_now'] / 1000)} кВт. За сутки — {_fmt(s['total_kwh'])} кВт·ч "
                f"на {round(s['cost'])} ₽, эко-рейтинг {s['rating']['letter']}.")
    if _has_stem(text, ["двер", "замок", "заперт"]):
        lock = next((d for d in all_devices if d["type"] == "lock"), None)
        return "Входная дверь заперта." if lock and lock["state"].get("locked") else "Входная дверь открыта."
    if _has_stem(text, ["охран", "сигнализац"]):
        alarm = next((d for d in all_devices if d["type"] == "alarm"), None)
        if not alarm:
            return "Сигнализация не установлена."
        if alarm["state"].get("triggered"):
            return "Внимание: сработала тревога!"
        return f"Режим охраны: «{catalog.ALARM_MODES.get(alarm['state'].get('mode'), '—')}»."
    if _has_stem(text, ["воздух", "aqi"]):
        p = next((d for d in all_devices if d["type"] == "purifier"), None)
        if not p:
            return "Датчика качества воздуха нет."
        aqi = p["state"].get("aqi", 0)
        word = "отличное" if aqi <= 25 else "нормальное" if aqi <= 50 else "так себе"
        return f"Качество воздуха {word}: AQI {aqi}."
    if _has_stem(text, ["пылесос", "уборк"]):
        v = next((d for d in all_devices if d["type"] == "vacuum"), None)
        if v:
            return f"Пылесос: {catalog.VACUUM_STATUSES.get(v['state'].get('status'))}, заряд {v['state'].get('battery')}%."
    if _has_stem(text, ["стирк", "стиральн"]):
        w = next((d for d in all_devices if d["type"] == "washer"), None)
        if w:
            st = w["state"]
            if st.get("status") == "running":
                return f"Идёт стирка «{st.get('program')}», осталось {st.get('remaining')} мин."
            return f"Стиральная машина: {catalog.WASHER_STATUSES.get(st.get('status'))}."
    if _has_stem(text, ["чайник"]):
        k = next((d for d in all_devices if d["type"] == "kettle"), None)
        if k:
            return f"Вода в чайнике {k['state'].get('temperature')}°" + (", нагревается." if k["state"].get("on") else ".")
    if _has_stem(text, ["включено", "работает", "горит", "включен"]):
        active = [d for d in in_room if d["active"] and d["type"] not in ("thermostat", "water", "curtains")]
        if not active:
            return "Сейчас ничего не включено." if not room_name else f"В комнате «{room_name}» ничего не включено."
        names = ", ".join(f"{d['name'].lower()}" + (f" ({d['room_name'].lower()})" if not room_name else "") for d in active[:8])
        more = f" и ещё {len(active) - 8}" if len(active) > 8 else ""
        return f"Включено {len(active)}: {names}{more}."
    if _has_stem(text, ["свет", "ламп"]):
        lights = [d for d in in_room if d["type"] == "light"]
        on = [d for d in lights if d["state"].get("on")]
        if not on:
            return "Весь свет выключен." if not room_name else f"В комнате «{room_name}» свет выключен."
        return f"Горит {len(on)} из {len(lights)}: " + ", ".join(f"{d['name'].lower()}" for d in on) + "."
    return None


def _status_summary(all_devices: list) -> str:
    lights = [d for d in all_devices if d["type"] == "light" and d["state"].get("on")]
    air = [d for d in all_devices if d["type"] == "thermostat" and d["name"] != "Тёплый пол"]
    avg = sum(d["state"]["current"] for d in air) / len(air) if air else None
    lock = next((d for d in all_devices if d["type"] == "lock"), None)
    alarm = next((d for d in all_devices if d["type"] == "alarm"), None)
    parts = [f"горит ламп: {len(lights)}"]
    if avg is not None:
        parts.append(f"в доме {_fmt(avg)}°")
    if lock:
        parts.append("дверь заперта" if lock["state"].get("locked") else "дверь открыта")
    if alarm:
        parts.append("охрана включена" if alarm["state"].get("mode") != "off" else "охрана снята")
    return "Всё в порядке: " + ", ".join(parts) + "."


def _split(text: str) -> list:
    parts = re.split(r"\s+(?:и|а также|а потом|потом|затем|после этого)\s+|[,;]\s*", text.strip())
    return [f" {p.strip()} " for p in parts if p.strip()]


def run(text: str, user: Optional[dict]) -> dict:
    raw = (text or "").strip()
    if not raw:
        return {"understood": False, "reply": "Скажите или напишите команду.", "actions": [], "devices": []}
    norm = normalize(raw[:300])
    rooms = db.fetch_all("SELECT slug, name FROM rooms ORDER BY sort_order, id")
    all_devices = devices.list_devices()

    if _has_stem(norm, ["помощ", "умеешь", "что ты можешь", "команды"]) and not _detect_type(norm):
        return {
            "understood": True,
            "reply": "Я Домовой. Управляю светом, климатом, шторами, техникой и охраной, запускаю сценарии и отвечаю на вопросы о доме. Например: «"
                     + "», «".join(EXAMPLES[:4]) + "».",
            "actions": [], "devices": [], "examples": EXAMPLES,
        }
    if _has_stem(norm, ["привет", "здравств", "добрый день", "добрый вечер", "хай"]) and not _detect_type(norm) and not _intent(norm):
        return {"understood": True, "reply": "Привет! Я Домовой. Чем помочь? " + _status_summary(all_devices), "actions": [], "devices": []}
    if _has_stem(norm, ["спасибо", "благодар"]):
        return {"understood": True, "reply": "Всегда пожалуйста!", "actions": [], "devices": []}

    actions, updated, errors = [], {}, []
    understood = False
    context = {"type": None, "room": None, "intent": None}

    scene_list = scenes.list_scenes()
    with devices.LOCK, db.transaction() as conn:
        for part in _split(norm):
            device_type = _detect_type(part)
            room = _detect_room(part, rooms)
            intent = _intent(part)
            scene = _detect_scene(part, scene_list)

            if scene and (device_type is None or _has_stem(part, ["сценар", "режим"])) and not (device_type == "tv" and scene["name"] == "Кино" and intent == "off"):
                result = devices_scene(scene, user, conn)
                for d in result["devices"]:
                    updated[d["id"]] = d
                actions.append(f"запустил сценарий «{scene['name']}» ({result['changed']} устр.)")
                understood = True
                continue

            if _is_question(part):
                answer = _answer_question(part, room, all_devices, rooms)
                if answer is None and _has_stem(part, ["как дела", "все ли", "все в порядке", "статус", "состояни", "отчет", "доложи"]):
                    answer = _status_summary(all_devices)
                if answer:
                    actions.append(answer)
                    understood = True
                    continue

            if device_type is None and context["type"] and (intent or _number(part) is not None or room):
                device_type = context["type"]
                if intent is None and _number(part) is None:
                    intent = context["intent"]
            if device_type is None:
                continue
            if room is None and context["room"] and device_type == context["type"]:
                room = context["room"]
            if intent is None and context["intent"] in ("on", "off") and not _number(part):
                intent = context["intent"]
            context.update({"type": device_type, "room": room, "intent": intent})

            candidates = [d for d in all_devices if d["type"] == device_type and d["is_online"]]
            if room not in (None, "*"):
                in_room = [d for d in candidates if d["room"] == room]
                if in_room:
                    candidates = in_room
                else:
                    room_name = next((r["name"] for r in rooms if r["slug"] == room), room)
                    errors.append(f"в комнате «{room_name}» нет устройства «{catalog.TYPE_LABELS[device_type].lower()}»")
                    understood = True
                    continue
            if device_type == "light" and room is None and intent not in ("on", "off"):
                lit = [d for d in candidates if d["state"].get("on")]
                if lit:
                    candidates = lit
            scored = [(d, _name_matches(d, part)) for d in candidates]
            best = max((s for _, s in scored), default=0)
            if best > 0:
                candidates = [d for d, s in scored if s == best]
            if not candidates:
                errors.append(f"не нашёл устройство «{catalog.TYPE_LABELS[device_type].lower()}»")
                understood = True
                continue

            if device_type == "light" and any(_has_stem(part, [stem]) for stem in COLORS):
                rgb = [d for d in candidates if d["state"].get("rgb")]
                if not rgb:
                    rgb = [d for d in all_devices if d["type"] == "light" and d["state"].get("rgb") and d["is_online"]]
                candidates = rgb or candidates
            patch, verb = _patch(device_type, intent, part, candidates[0])
            if patch is None:
                continue
            understood = True
            changed = []
            for d in candidates:
                try:
                    dev_patch, _ = _patch(device_type, intent, part, d)
                    dev_patch = dict(dev_patch or patch)
                    if device_type == "light" and "color" in dev_patch and not d["state"].get("rgb"):
                        dev_patch.pop("color")
                    res = devices.update_state(d["id"], dev_patch, user, "assistant", True, conn)
                    updated[res["id"]] = res
                    changed.append(res)
                    d["state"] = res["state"]
                except catalog.StateError as exc:
                    errors.append(f"{d['name']}: {exc}")
            if changed:
                if len(changed) == 1:
                    target_name = f"«{changed[0]['name']}»" + (f" ({changed[0]['room_name'].lower()})" if room in (None, "*") and device_type in ("light", "thermostat", "curtains") else "")
                else:
                    where = "во всём доме" if room in (None, "*") else f"в комнате «{changed[0]['room_name']}»"
                    target_name = f"{catalog.TYPE_LABELS[device_type].lower()} {where} ({len(changed)} устр.)"
                actions.append(f"{verb}: {target_name}")

        reply = _compose(actions, errors, understood)
        devices.log_event(
            f"Команда «{raw[:120]}» — {reply}"[:300],
            "success" if understood and not errors else "warning" if understood else "info",
            "assistant",
            user["id"] if user else None,
            None,
            conn,
        )
    return {"understood": understood, "reply": reply, "actions": actions, "errors": errors, "devices": list(updated.values())}


def devices_scene(scene: dict, user: Optional[dict], conn) -> dict:
    changed = {}
    for action in scene["actions"]:
        result = devices.apply_target(action["target"], action["state"], user, "assistant", True, conn)
        for d in result["updated"]:
            changed[d["id"]] = d
    return {"changed": len(changed), "devices": list(changed.values())}


def _compose(actions: list, errors: list, understood: bool) -> str:
    if not understood:
        return "Не понял команду. Попробуйте, например: «Включи свет на кухне» или «Сделай в спальне 22 градуса»."
    parts = [a[0].upper() + a[1:] for a in actions if a]
    text = ". ".join(p.rstrip(".") for p in parts)
    if text:
        text += "."
    if errors:
        text += (" " if text else "") + "Не получилось: " + "; ".join(errors) + "."
    return text.strip() or "Готово."
