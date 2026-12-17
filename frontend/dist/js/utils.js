export function esc(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
export function qs(selector, root = document) {
    return root.querySelector(selector);
}
export function qsa(selector, root = document) {
    return Array.from(root.querySelectorAll(selector));
}
export function html(markup) {
    const tpl = document.createElement("template");
    tpl.innerHTML = markup.trim();
    return tpl.content.firstElementChild;
}
export function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}
export function pad(n) {
    return String(n).padStart(2, "0");
}
export function hourLabel(hour) {
    const total = Math.round(hour * 60);
    const h = Math.floor(total / 60) % 24;
    const m = total % 60;
    return `${pad(hour >= 24 ? 24 : h)}:${pad(hour >= 24 ? 0 : m)}`;
}
export function nowHour() {
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}
export function timeToHour(time) {
    const [h, m] = time.split(":").map(Number);
    return h + m / 60;
}
export function plural(n, one, few, many) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11)
        return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14))
        return few;
    return many;
}
export function relTime(iso) {
    const diff = (Date.now() - new Date(iso).getTime()) / 1000;
    if (diff < 45)
        return "только что";
    if (diff < 3600) {
        const m = Math.round(diff / 60);
        return `${m} ${plural(m, "минуту", "минуты", "минут")} назад`;
    }
    if (diff < 86400) {
        const h = Math.round(diff / 3600);
        return `${h} ${plural(h, "час", "часа", "часов")} назад`;
    }
    return new Date(iso).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
export function fullTime(iso) {
    return new Date(iso).toLocaleString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    });
}
export function formatPower(watts) {
    if (watts >= 1000)
        return `${(watts / 1000).toFixed(2).replace(".", ",")} кВт`;
    return `${Math.round(watts)} Вт`;
}
export function formatTemp(value) {
    if (value === null || value === undefined)
        return "—";
    return `${value.toFixed(1).replace(".", ",")}°`;
}
export function kelvinToRgb(kelvin) {
    const t = kelvin / 100;
    let r;
    let g;
    let b;
    if (t <= 66) {
        r = 255;
        g = 99.4708025861 * Math.log(t) - 161.1195681661;
        b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
    }
    else {
        r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
        g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
        b = 255;
    }
    return [clamp(Math.round(r), 0, 255), clamp(Math.round(g), 0, 255), clamp(Math.round(b), 0, 255)];
}
export function kelvinCss(kelvin) {
    const [r, g, b] = kelvinToRgb(kelvin);
    return `rgb(${r}, ${g}, ${b})`;
}
export function hexToRgb(hex) {
    const value = parseInt(hex.replace("#", ""), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
export function mix(a, b, t) {
    return [
        Math.round(a[0] + (b[0] - a[0]) * t),
        Math.round(a[1] + (b[1] - a[1]) * t),
        Math.round(a[2] + (b[2] - a[2]) * t),
    ];
}
export function rgbCss(c) {
    return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}
export function tempTint(t) {
    if (t === null || t === undefined)
        return { color: "transparent", opacity: 0 };
    const neutral = 21.5;
    const delta = t - neutral;
    const opacity = clamp(Math.abs(delta) / 4, 0, 1) * 0.3;
    return { color: delta < 0 ? "#4fa3ff" : "#ff7a45", opacity };
}
export function waterColor(temp) {
    const ratio = clamp((temp - 20) / 80, 0, 1);
    return rgbCss(mix([111, 183, 255], [255, 96, 64], ratio));
}
export function debounce(fn, ms) {
    let timer;
    return (...args) => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => fn(...args), ms);
    };
}
export function setRangeFill(input) {
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const value = Number(input.value);
    input.style.setProperty("--p", `${((value - min) / (max - min)) * 100}%`);
}
export function isEditing(el) {
    return !!el && (el === document.activeElement || el.dataset.dragging === "1");
}
export function animateNumber(el, to, decimals = 0, suffix = "") {
    const from = Number(el.dataset.value ?? to);
    el.dataset.value = String(to);
    if (from === to || !el.isConnected) {
        el.textContent = to.toFixed(decimals).replace(".", ",") + suffix;
        return;
    }
    const start = performance.now();
    const duration = 700;
    const step = (now) => {
        const p = clamp((now - start) / duration, 0, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = (from + (to - from) * eased).toFixed(decimals).replace(".", ",") + suffix;
        if (p < 1)
            requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}
export function ripple(target, event) {
    const rect = target.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const dot = document.createElement("span");
    dot.className = "ripple";
    dot.style.width = dot.style.height = `${size}px`;
    dot.style.left = `${event.clientX - rect.left - size / 2}px`;
    dot.style.top = `${event.clientY - rect.top - size / 2}px`;
    target.appendChild(dot);
    window.setTimeout(() => dot.remove(), 900);
}
export function greeting(hour) {
    if (hour < 5)
        return "Доброй ночи";
    if (hour < 12)
        return "Доброе утро";
    if (hour < 18)
        return "Добрый день";
    return "Добрый вечер";
}
