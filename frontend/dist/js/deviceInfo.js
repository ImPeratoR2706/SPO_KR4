import { store } from "./store.js";
import { formatPower, kelvinCss } from "./utils.js";
export function isActive(d) {
    const s = d.state;
    switch (d.type) {
        case "light":
        case "kettle":
        case "purifier":
        case "tv":
        case "socket":
            return !!s.on;
        case "thermostat":
            return s.mode !== "off";
        case "curtains":
            return (s.position ?? 0) > 0;
        case "vacuum":
            return s.status === "cleaning" || s.status === "returning";
        case "lock":
            return !s.locked;
        case "alarm":
            return s.mode !== "off";
        case "washer":
            return s.status === "running";
        case "speaker":
            return !!s.playing;
        case "water":
            return !!s.valve_open;
        default:
            return false;
    }
}
export function lightColor(d) {
    if (d.state.rgb && d.state.color)
        return d.state.color;
    return kelvinCss(d.state.color_temp ?? 4000);
}
export function thermoTrend(d) {
    const s = d.state;
    if (s.mode === "off")
        return "off";
    const gap = (s.target ?? 0) - (s.current ?? 0);
    if ((s.mode === "heat" || s.mode === "auto") && gap > 0.2)
        return "heat";
    if ((s.mode === "cool" || s.mode === "auto") && gap < -0.2)
        return "cool";
    return "idle";
}
export function deviceColor(d) {
    const s = d.state;
    switch (d.type) {
        case "light":
            return lightColor(d);
        case "thermostat": {
            const t = thermoTrend(d);
            return t === "heat" ? "#ff7a45" : t === "cool" ? "#4fa3ff" : "#2ed3a5";
        }
        case "curtains":
            return "#22d3ee";
        case "vacuum":
            return "#22d3ee";
        case "lock":
            return s.locked ? "#2ed3a5" : "#ffb547";
        case "alarm":
            return s.triggered ? "#ff5d7a" : "#2ed3a5";
        case "kettle":
            return "#ff7a45";
        case "washer":
            return "#4fa3ff";
        case "purifier":
            return "#22d3ee";
        case "tv":
            return "#7c5cff";
        case "speaker":
            return "#ff5d9a";
        case "socket":
            return "#2ed3a5";
        case "water":
            return s.leak ? "#ff5d7a" : "#4fa3ff";
        default:
            return "#7c5cff";
    }
}
function label(map, key) {
    return (map && map[key]) || key;
}
export function statusText(d) {
    const s = d.state;
    const meta = store.meta;
    if (!d.is_online)
        return "Нет связи";
    switch (d.type) {
        case "light":
            return s.on ? `Включено · ${s.brightness}%` : "Выключено";
        case "thermostat": {
            if (s.mode === "off")
                return `Выключен · ${String(s.current).replace(".", ",")}°`;
            const trend = thermoTrend(d);
            const word = trend === "heat" ? "Нагрев" : trend === "cool" ? "Охлаждение" : "Поддерживает";
            return `${word} · ${String(s.current).replace(".", ",")}° → ${String(s.target).replace(".", ",")}°`;
        }
        case "curtains":
            return s.position >= 100 ? "Открыты" : s.position <= 0 ? "Закрыты" : `Открыты на ${s.position}%`;
        case "vacuum":
            return `${label(meta?.vacuum_statuses, s.status)} · заряд ${s.battery}%`;
        case "lock":
            return s.locked ? "Дверь заперта" : "Дверь открыта";
        case "alarm":
            return s.triggered ? "ТРЕВОГА!" : `Охрана: ${label(meta?.alarm_modes, s.mode)}`;
        case "kettle":
            return s.on ? `Нагрев · ${s.temperature}° → ${s.target}°` : `Вода ${s.temperature}°`;
        case "washer":
            if (s.status === "running")
                return `«${s.program}» · осталось ${s.remaining} мин`;
            if (s.status === "paused")
                return `Пауза · осталось ${s.remaining} мин`;
            if (s.status === "done")
                return "Стирка завершена";
            return `Ожидание · «${s.program}»`;
        case "purifier":
            return s.on ? `${label(meta?.purifier_modes, s.mode)} · AQI ${s.aqi}` : `Выключен · AQI ${s.aqi}`;
        case "tv":
            return s.on ? `Включён · ${s.source}` : "Выключен";
        case "speaker":
            return s.playing ? `Играет «${s.station}»` : `Пауза · ${s.station}`;
        case "socket":
            return s.on ? `Включена · ${formatPower(d.power_w)}` : "Выключена";
        case "water":
            if (s.leak)
                return "Протечка! Кран перекрыт";
            return s.valve_open ? "Кран открыт" : "Кран перекрыт";
        default:
            return "";
    }
}
export function quickToggle(d) {
    const s = d.state;
    switch (d.type) {
        case "light":
        case "kettle":
        case "purifier":
        case "tv":
        case "socket":
            return { on: !s.on };
        case "speaker":
            return { playing: !s.playing };
        case "lock":
            return { locked: !s.locked };
        case "curtains":
            return { position: s.position > 0 ? 0 : 100 };
        case "thermostat":
            return { mode: s.mode === "off" ? "auto" : "off" };
        case "water":
            return s.leak ? null : { valve_open: !s.valve_open };
        case "vacuum":
            return { status: s.status === "cleaning" ? "docked" : "cleaning" };
        case "alarm":
            return { mode: s.mode === "off" ? "away" : "off" };
        default:
            return null;
    }
}
export function estimatePower(d) {
    const s = d.state;
    const w = d.power_w;
    if (!d.is_online)
        return 0;
    switch (d.type) {
        case "light":
            return s.on ? (w * (s.brightness ?? 100)) / 100 : 0;
        case "thermostat":
            return thermoTrend(d) === "heat" || thermoTrend(d) === "cool" ? w : s.mode === "off" ? 0 : w * 0.03;
        case "vacuum":
            return s.status === "cleaning" ? w : s.status === "docked" && s.battery < 100 ? w * 0.6 : 0;
        case "kettle":
            return s.on ? w : 0;
        case "washer":
            return s.status === "running" ? w : 0;
        case "purifier":
            return s.on ? w * (s.mode === "turbo" ? 1.6 : s.mode === "night" ? 0.4 : 1) : 0;
        case "tv":
        case "socket":
            return s.on ? w : w * 0.01;
        case "speaker":
            return s.playing ? w : 2;
        default:
            return w;
    }
}
