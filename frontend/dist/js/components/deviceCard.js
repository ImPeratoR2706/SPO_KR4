import { deviceColor, isActive, lightColor, statusText, thermoTrend } from "../deviceInfo.js";
import { icon, TYPE_ICON } from "../icons.js";
import { store } from "../store.js";
import { switchHtml } from "../ui.js";
import { esc, formatPower, isEditing, kelvinCss, qs, qsa, setRangeFill, waterColor } from "../utils.js";
import { bindDial, dialHtml, setDial } from "./thermostatDial.js";
const SWATCHES = ["#7c5cff", "#22d3ee", "#2ed3a5", "#ffb547", "#ff5d7a", "#ff3d9a", "#6a3df0", "#ffffff"];
const SWITCH_TYPES = new Set(["light", "kettle", "purifier", "tv", "socket", "speaker", "water", "thermostat"]);
let uid = 0;
function switchPatch(d, checked) {
    switch (d.type) {
        case "thermostat":
            return { mode: checked ? "auto" : "off" };
        case "water":
            return { valve_open: checked };
        case "speaker":
            return { playing: checked };
        default:
            return { on: checked };
    }
}
function switchValue(d) {
    switch (d.type) {
        case "thermostat":
            return d.state.mode !== "off";
        case "water":
            return !!d.state.valve_open;
        case "speaker":
            return !!d.state.playing;
        default:
            return !!d.state.on;
    }
}
function seg(items, act, attr, extra = "") {
    return `<div class="seg ${extra}">${items
        .map(([value, label, ico]) => `<button class="seg-btn" data-act="${act}" data-${attr}="${esc(value)}">${ico ? icon(ico) : ""}${esc(label)}</button>`)
        .join("")}</div>`;
}
function bulbSvg() {
    const id = ++uid;
    const rays = Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        const x1 = 46 + Math.cos(a) * 40;
        const y1 = 38 + Math.sin(a) * 40;
        const x2 = 46 + Math.cos(a) * 50;
        const y2 = 38 + Math.sin(a) * 50;
        return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
    }).join("");
    return `<svg class="bulb" viewBox="0 0 92 110"><defs><radialGradient id="halo-${id}"><stop offset="0" style="stop-color:var(--lc)" stop-opacity="0.85"/><stop offset="1" style="stop-color:var(--lc)" stop-opacity="0"/></radialGradient></defs>
    <circle class="halo" cx="46" cy="40" r="58" fill="url(#halo-${id})"/><g class="rays">${rays}</g>
    <path class="glass" d="M46 10a28 28 0 0 0-16.5 50.6c3.8 2.9 5.5 6.6 5.5 11.4h22c0-4.8 1.7-8.5 5.5-11.4A28 28 0 0 0 46 10z"/>
    <path class="filament" d="M38 62l4-15 4 8 4-8 4 15"/>
    <rect class="base" x="35" y="75" width="22" height="6" rx="2"/><rect class="base" x="37" y="83" width="18" height="6" rx="2"/><rect class="base" x="41" y="91" width="10" height="5" rx="2"/></svg>`;
}
function padlockSvg() {
    return `<svg class="padlock" viewBox="0 0 84 104"><path class="shackle" d="M22 50V32a20 20 0 0 1 40 0v18"/><rect class="body" x="10" y="46" width="64" height="52" rx="13"/><circle class="hole" cx="42" cy="68" r="6"/><rect class="hole" x="39" y="70" width="6" height="14" rx="3"/></svg>`;
}
function visual(d) {
    const meta = store.meta;
    switch (d.type) {
        case "light":
            return `<button class="bulb-btn" data-act="toggle" aria-label="Включить или выключить">${bulbSvg()}</button>`;
        case "thermostat":
            return dialHtml();
        case "curtains":
            return `<div class="curtain-vis"><div class="rod"></div><div class="cl"></div><div class="cr"></div></div>`;
        case "vacuum":
            return `<div class="robot-vis"><div class="disc"></div><div class="sensor"></div><div class="brush"></div></div>`;
        case "lock":
            return `<button class="lock-btn" data-act="lock" aria-label="Запереть или открыть">${padlockSvg()}</button>`;
        case "alarm":
            return `<div class="shield">${icon("shield")}</div>`;
        case "kettle":
            return `<div class="kettle-vis"><div class="steam"></div><div class="k-lid"></div><div class="k-handle"></div><div class="k-body"><div class="k-water"><i class="bubble"></i><i class="bubble"></i><i class="bubble"></i></div></div></div>`;
        case "washer":
            return `<div class="washer-vis"><div class="panel"></div><div class="led"></div><div class="door"><div class="drum"><i class="cloth"></i><i class="cloth c2"></i></div></div></div>`;
        case "purifier":
            return `<div class="fan-vis">${icon("fan")}</div>`;
        case "tv":
            return `<div class="tv-vis"><div class="screen"></div><span class="label"></span></div>`;
        case "speaker":
            return `<div class="speaker-vis"><div class="eq">${"<span></span>".repeat(7)}</div><div class="station"></div></div>`;
        case "socket":
            return `<div class="socket-vis"><div class="holes"><i></i><i></i></div></div>`;
        case "water":
            return `<div class="water-vis"><div class="pipe"><div class="flow"></div></div><div class="valve"></div><div class="leak"><i></i><i></i><i></i></div></div>`;
        default:
            return meta ? "" : "";
    }
}
function controls(d) {
    const meta = store.meta;
    switch (d.type) {
        case "light": {
            let out = `<div class="range-label"><span>Яркость</span><b data-v="brightness"></b></div><input class="range warm" type="range" min="1" max="100" data-k="brightness" aria-label="Яркость">`;
            if (d.state.rgb) {
                out += `<div class="range-label"><span>Цвет подсветки</span></div><div class="swatches">${SWATCHES.map((c) => `<button class="swatch" data-act="color" data-color="${c}" style="--sw:${c}" aria-label="Цвет ${c}"></button>`).join("")}</div>`;
            }
            else {
                out += `<div class="range-label"><span>Тёплый · Холодный</span><b data-v="color_temp"></b></div><input class="range ctemp" type="range" min="2200" max="6500" step="100" data-k="color_temp" aria-label="Цветовая температура">`;
            }
            return out;
        }
        case "thermostat":
            return `<div class="thermo-row" style="justify-content:center"><button class="round-btn" data-act="temp" data-d="-0.5" aria-label="Холоднее">${icon("minus")}</button><span class="humidity">${icon("drop")}<span data-v="humidity"></span></span><button class="round-btn" data-act="temp" data-d="0.5" aria-label="Теплее">${icon("plus")}</button></div>` +
                seg([["auto", "Авто", "auto"], ["heat", "Нагрев", "flame"], ["cool", "Холод", "snow"], ["off", "Выкл", "power"]], "mode", "mode");
        case "curtains":
            return `<div class="range-label"><span>Открыто</span><b data-v="position"></b></div><input class="range" type="range" min="0" max="100" step="5" data-k="position" aria-label="Положение штор">
        <div class="dev-actions"><button class="btn btn-ghost btn-sm" data-act="pos" data-v="0">Закрыть</button><button class="btn btn-ghost btn-sm" data-act="pos" data-v="50">50%</button><button class="btn btn-ghost btn-sm" data-act="pos" data-v="100">Открыть</button></div>`;
        case "vacuum":
            return `<div class="range-label"><span>Заряд батареи</span><b data-v="battery"></b></div><div class="meter battery"><i></i></div>
        <div class="range-label"><span>Прогресс уборки</span><b data-v="progress"></b></div><div class="meter progress"><i></i></div>
        <div class="dev-actions"><button class="btn btn-primary btn-sm" data-act="vac" data-s="cleaning">${icon("play")}Старт</button><button class="btn btn-ghost btn-sm" data-act="vac" data-s="paused">${icon("pause")}Пауза</button><button class="btn btn-ghost btn-sm" data-act="vac" data-s="docked">${icon("home")}На базу</button></div>`;
        case "lock":
            return `<button class="btn btn-ghost btn-block" data-act="lock" data-label></button>`;
        case "alarm":
            return seg([["off", "Снята", "power"], ["home", "Я дома", "home"], ["away", "Нет дома", "shield"]], "alarm", "mode") +
                `<button class="btn btn-danger btn-block" data-act="reset" hidden>${icon("alert")}Сбросить тревогу</button>`;
        case "kettle":
            return `<div class="range-label"><span>Нагреть до</span></div>` + seg((meta?.kettle_targets ?? [40, 60, 70, 80, 90, 100]).map((t) => [String(t), `${t}°`]), "ktarget", "t");
        case "washer": {
            const programs = Object.entries(meta?.washer_programs ?? {});
            return `<select class="select" data-k="program" aria-label="Программа стирки">${programs.map(([name, min]) => `<option value="${esc(name)}">${esc(name)} · ${min} мин</option>`).join("")}</select>
        <div class="meter progress"><i></i></div>
        <div class="dev-actions"><button class="btn btn-primary btn-sm" data-act="wash" data-s="running">${icon("play")}Старт</button><button class="btn btn-ghost btn-sm" data-act="wash" data-s="paused">${icon("pause")}Пауза</button><button class="btn btn-ghost btn-sm" data-act="wash" data-s="idle">${icon("stop")}Стоп</button></div>`;
        }
        case "purifier":
            return `<div class="spread"><span class="muted">Качество воздуха</span><span class="aqi" data-v="aqi"></span></div>` +
                seg(Object.entries(meta?.purifier_modes ?? { auto: "Авто", night: "Ночной", turbo: "Турбо" }).map(([k, v]) => [k, v]), "pmode", "mode");
        case "tv":
            return `<div class="range-label"><span>Громкость</span><b data-v="volume"></b></div><input class="range" type="range" min="0" max="100" data-k="volume" aria-label="Громкость">
        <div class="filters">${(meta?.tv_sources ?? []).map((s) => `<button class="chip" data-act="source" data-s="${esc(s)}">${esc(s)}</button>`).join("")}</div>`;
        case "speaker":
            return `<div class="row" style="justify-content:center"><button class="round-btn" data-act="station" data-d="-1" aria-label="Предыдущая">${icon("skipBack")}</button><button class="round-btn" data-act="play" aria-label="Воспроизведение" style="width:52px;height:52px"></button><button class="round-btn" data-act="station" data-d="1" aria-label="Следующая">${icon("skipForward")}</button></div>
        <div class="range-label"><span>Громкость</span><b data-v="volume"></b></div><input class="range" type="range" min="0" max="100" data-k="volume" aria-label="Громкость">`;
        case "socket":
            return `<div class="spread"><span class="muted">Номинальная мощность</span><span class="power-read">${formatPower(d.power_w)}</span></div><div class="spread"><span class="muted">Сейчас</span><span class="power-read" data-v="power"></span></div>`;
        case "water":
            return `<div class="leak-alert" hidden>${icon("alert")}Протечка! Подача воды перекрыта автоматически</div>
        <button class="btn btn-ghost btn-block" data-act="leak"></button>`;
        default:
            return "";
    }
}
export function createDeviceCard(d) {
    const el = document.createElement("div");
    el.className = "card dev-card";
    el.dataset.id = String(d.id);
    el.dataset.type = d.type;
    el.innerHTML = `<div class="dev-head"><div class="dev-ico">${icon(TYPE_ICON[d.type])}</div><div class="dev-title"><div class="dev-name"></div><div class="dev-room"></div></div>${SWITCH_TYPES.has(d.type) ? switchHtml(false, 'data-k="switch"', "Включить или выключить") : ""}</div>
    <div class="dev-visual">${visual(d)}</div>
    <div class="dev-status"></div>
    <div class="dev-controls">${controls(d)}</div>`;
    bind(el);
    updateDeviceCard(el, d);
    return el;
}
function current(el) {
    return store.devices.get(Number(el.dataset.id));
}
function send(el, patch) {
    const d = current(el);
    if (!d)
        return;
    el.classList.remove("flash");
    void el.offsetWidth;
    el.classList.add("flash");
    store.control(d.id, patch);
}
function bind(el) {
    el.addEventListener("change", (e) => {
        const t = e.target;
        const d = current(el);
        if (!d || !t.dataset.k)
            return;
        if (t.dataset.k === "switch") {
            send(el, switchPatch(d, t.checked));
            return;
        }
        if (t.dataset.k === "program") {
            send(el, { program: t.value });
            return;
        }
        const value = Number(t.value);
        const patch = { [t.dataset.k]: value };
        if (d.type === "light")
            patch.on = true;
        send(el, patch);
    });
    el.addEventListener("input", (e) => {
        const t = e.target;
        if (t.type !== "range")
            return;
        setRangeFill(t);
        const k = t.dataset.k || "";
        const label = qs(`[data-v="${k}"]`, el);
        const v = Number(t.value);
        if (label)
            label.textContent = k === "color_temp" ? `${v} K` : `${v}%`;
        if (k === "brightness")
            el.style.setProperty("--lo", String(0.25 + (v / 100) * 0.75));
        if (k === "color_temp")
            el.style.setProperty("--lc", kelvinCss(v));
        if (k === "position")
            qs(".curtain-vis", el)?.style.setProperty("--pos", String(v / 100));
    });
    el.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-act]");
        const d = current(el);
        if (!btn || !d)
            return;
        const s = d.state;
        const meta = store.meta;
        switch (btn.dataset.act) {
            case "toggle":
                send(el, { on: !s.on });
                break;
            case "color":
                send(el, { color: btn.dataset.color, on: true });
                break;
            case "temp":
                send(el, { target: Math.min(30, Math.max(10, Number(s.target) + Number(btn.dataset.d))) });
                break;
            case "mode":
                send(el, { mode: btn.dataset.mode });
                break;
            case "pos":
                send(el, { position: Number(btn.dataset.v) });
                break;
            case "vac":
                send(el, { status: btn.dataset.s });
                break;
            case "lock":
                send(el, { locked: !s.locked });
                break;
            case "alarm":
                send(el, { mode: btn.dataset.mode });
                break;
            case "reset":
                send(el, { triggered: false });
                break;
            case "ktarget":
                send(el, { target: Number(btn.dataset.t) });
                break;
            case "wash":
                send(el, { status: btn.dataset.s });
                break;
            case "pmode":
                send(el, { mode: btn.dataset.mode, on: true });
                break;
            case "source":
                send(el, { source: btn.dataset.s, on: true });
                break;
            case "play":
                send(el, { playing: !s.playing });
                break;
            case "station": {
                const list = meta?.stations ?? [];
                const idx = Math.max(0, list.indexOf(s.station));
                const next = list[(idx + Number(btn.dataset.d) + list.length) % list.length];
                if (next)
                    send(el, { station: next, playing: true });
                break;
            }
            case "leak":
                send(el, s.leak ? { leak: false } : { leak: true });
                break;
        }
    });
    const dial = qs(".thermo-dial", el);
    if (dial) {
        bindDial(dial, (value) => {
            const d = current(el);
            if (d)
                setDial(dial, value, Number(d.state.current), thermoTrend({ ...d, state: { ...d.state, target: value } }), d.state.mode === "off");
        }, (value) => send(el, { target: value }));
    }
}
function setRange(el, key, value, text) {
    const input = qs(`input[data-k="${key}"]`, el);
    if (input && !isEditing(input)) {
        input.value = String(value);
        setRangeFill(input);
    }
    const label = qs(`[data-v="${key}"]`, el);
    if (label && !(input && isEditing(input)))
        label.textContent = text;
}
function activeSeg(el, act, attr, value) {
    qsa(`[data-act="${act}"]`, el).forEach((b) => {
        const on = b.dataset[attr] === value;
        b.classList.toggle("active", on);
        if (act === "mode")
            ["heat", "cool", "auto"].forEach((m) => b.classList.toggle(m, on && value === m));
    });
}
export function updateDeviceCard(el, d) {
    const s = d.state;
    const color = deviceColor(d);
    el.style.setProperty("--c", color);
    el.classList.toggle("on", isActive(d) && d.is_online);
    el.classList.toggle("offline", !d.is_online);
    const name = qs(".dev-name", el);
    if (name)
        name.textContent = d.name;
    const room = qs(".dev-room", el);
    if (room)
        room.textContent = d.room_name;
    const status = qs(".dev-status", el);
    if (status)
        status.textContent = statusText(d);
    const sw = qs('input[data-k="switch"]', el);
    if (sw) {
        sw.checked = switchValue(d);
        sw.disabled = !d.is_online || (d.type === "water" && !!s.leak);
    }
    switch (d.type) {
        case "light":
            el.style.setProperty("--lc", lightColor(d));
            el.style.setProperty("--lo", String(0.25 + ((s.brightness ?? 100) / 100) * 0.75));
            setRange(el, "brightness", s.brightness, `${s.brightness}%`);
            if (!s.rgb)
                setRange(el, "color_temp", s.color_temp, `${s.color_temp} K`);
            qsa(".swatch", el).forEach((b) => b.classList.toggle("active", b.dataset.color === String(s.color).toLowerCase()));
            break;
        case "thermostat": {
            const dial = qs(".thermo-dial", el);
            if (dial && !isEditing(dial))
                setDial(dial, Number(s.target), Number(s.current), thermoTrend(d), s.mode === "off");
            const hum = qs('[data-v="humidity"]', el);
            if (hum)
                hum.textContent = `влажность ${s.humidity}%`;
            activeSeg(el, "mode", "mode", s.mode);
            break;
        }
        case "curtains":
            qs(".curtain-vis", el)?.style.setProperty("--pos", String((s.position ?? 0) / 100));
            setRange(el, "position", s.position, `${s.position}%`);
            break;
        case "vacuum": {
            const bat = qs(".meter.battery", el);
            if (bat) {
                bat.style.setProperty("--v", `${s.battery}%`);
                bat.classList.toggle("low", s.battery < 25);
            }
            qs(".meter.progress", el)?.style.setProperty("--v", `${s.progress}%`);
            const b = qs('[data-v="battery"]', el);
            if (b)
                b.textContent = `${s.battery}%`;
            const p = qs('[data-v="progress"]', el);
            if (p)
                p.textContent = `${s.progress}%`;
            qsa('[data-act="vac"]', el).forEach((btn) => {
                const st = btn.dataset.s;
                btn.disabled = (st === "cleaning" && s.status === "cleaning") || (st === "paused" && s.status !== "cleaning") || (st === "docked" && s.status === "docked");
            });
            break;
        }
        case "lock": {
            const pad = qs(".padlock", el);
            if (pad) {
                pad.classList.toggle("locked", !!s.locked);
                pad.classList.toggle("open", !s.locked);
            }
            const btn = qs('[data-label]', el);
            if (btn)
                btn.innerHTML = s.locked ? `${icon("unlock")}Открыть дверь` : `${icon("lock")}Запереть дверь`;
            break;
        }
        case "alarm": {
            const shield = qs(".shield", el);
            if (shield) {
                shield.classList.toggle("armed", s.mode !== "off");
                shield.classList.toggle("triggered", !!s.triggered);
            }
            activeSeg(el, "alarm", "mode", s.mode);
            const reset = qs('[data-act="reset"]', el);
            if (reset)
                reset.hidden = !s.triggered;
            break;
        }
        case "kettle":
            qs(".kettle-vis", el)?.style.setProperty("--wc", waterColor(Number(s.temperature)));
            activeSeg(el, "ktarget", "t", String(s.target));
            break;
        case "washer": {
            const select = qs('select[data-k="program"]', el);
            const running = s.status === "running" || s.status === "paused";
            if (select && !isEditing(select))
                select.value = s.program;
            if (select)
                select.disabled = running;
            const total = store.meta?.washer_programs?.[s.program] ?? 60;
            const done = s.status === "done" ? 100 : running ? Math.round((1 - s.remaining / total) * 100) : 0;
            qs(".meter.progress", el)?.style.setProperty("--v", `${done}%`);
            qsa('[data-act="wash"]', el).forEach((btn) => {
                const st = btn.dataset.s;
                btn.disabled = (st === "running" && s.status === "running") || (st === "paused" && s.status !== "running") || (st === "idle" && s.status === "idle");
                if (st === "idle")
                    btn.innerHTML = s.status === "done" ? `${icon("check")}Забрать бельё` : `${icon("stop")}Стоп`;
            });
            break;
        }
        case "purifier": {
            const fan = qs(".fan-vis", el);
            if (fan)
                fan.style.setProperty("--speed", s.mode === "turbo" ? "0.45s" : s.mode === "night" ? "2.6s" : "1.1s");
            const aqi = qs('[data-v="aqi"]', el);
            if (aqi) {
                aqi.textContent = `AQI ${s.aqi}`;
                aqi.className = `aqi ${s.aqi <= 25 ? "good" : s.aqi <= 50 ? "mid" : "bad"}`;
            }
            activeSeg(el, "pmode", "mode", s.mode);
            break;
        }
        case "tv": {
            const label = qs(".tv-vis .label", el);
            if (label)
                label.textContent = s.source;
            setRange(el, "volume", s.volume, `${s.volume}`);
            qsa('[data-act="source"]', el).forEach((b) => b.classList.toggle("active", b.dataset.s === s.source));
            break;
        }
        case "speaker": {
            const st = qs(".station", el);
            if (st)
                st.textContent = s.station;
            const play = qs('[data-act="play"]', el);
            if (play)
                play.innerHTML = icon(s.playing ? "pause" : "play");
            setRange(el, "volume", s.volume, `${s.volume}`);
            break;
        }
        case "socket": {
            const p = qs('[data-v="power"]', el);
            if (p)
                p.textContent = formatPower(s.on ? d.power_w : 0);
            break;
        }
        case "water": {
            qs(".water-vis", el)?.classList.toggle("leaking", !!s.leak);
            const alert = qs(".leak-alert", el);
            if (alert)
                alert.hidden = !s.leak;
            const btn = qs('[data-act="leak"]', el);
            if (btn)
                btn.innerHTML = s.leak ? `${icon("check")}Протечка устранена` : `${icon("drop")}Тест датчика протечки`;
            break;
        }
    }
}
export function mountCards(container, devices) {
    const map = new Map();
    container.innerHTML = "";
    devices.forEach((d) => {
        const card = createDeviceCard(d);
        map.set(d.id, card);
        container.appendChild(card);
    });
    return map;
}
