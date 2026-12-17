import { api } from "../api.js";
import { bindTableToggle, fmt, lineChart, SERIES, sparkline, tableHtml } from "../components/charts.js";
import { createDeviceCard, updateDeviceCard } from "../components/deviceCard.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { esc, formatTemp, qs, qsa } from "../utils.js";
export function renderClimate(root) {
    root.innerHTML = `
    <div class="stats">
      <div class="card stat" style="--c: var(--heat)"><div class="stat-ico">${icon("thermo")}</div><div><div class="stat-label">Средняя температура</div><div class="stat-value" data-v="avg">—</div></div></div>
      <div class="card stat" style="--c: var(--cool)"><div class="stat-ico">${icon("drop")}</div><div><div class="stat-label">Влажность</div><div class="stat-value" data-v="hum">—</div></div></div>
      <div class="card stat" style="--c: var(--accent-2)"><div class="stat-ico">${icon("wind")}</div><div><div class="stat-label">Качество воздуха</div><div class="stat-value" data-v="aqi">—</div></div></div>
      <div class="card stat" style="--c: var(--accent)"><div class="stat-ico">${icon("sun")}</div><div><div class="stat-label">На улице</div><div class="stat-value" data-v="out">—</div></div></div>
    </div>
    <div class="card">
      <div class="card-head"><h2>${icon("sparkles")}Быстрые режимы для всего дома</h2></div>
      <div class="row">
        <button class="btn btn-ghost" data-preset="eco">${icon("moonStar")}Эко · 19°</button>
        <button class="btn btn-ghost" data-preset="comfort">${icon("home2")}Комфорт · 22°</button>
        <button class="btn btn-ghost" data-preset="warm">${icon("flame")}Тепло · 24°</button>
        <button class="btn btn-danger" data-preset="off">${icon("power")}Выключить климат</button>
      </div>
    </div>
    <section class="card chart-card" data-card="history">
      <div class="card-head"><h2>${icon("history")}<span data-h-title>История температуры</span></h2>
        <div class="row">
          <div class="seg" data-metric><button class="seg-btn active" data-m="temperature">${icon("thermo")}Температура</button><button class="seg-btn" data-m="humidity">${icon("drop")}Влажность</button></div>
          <div class="seg" data-hours><button class="seg-btn" data-h="6">6 ч</button><button class="seg-btn active" data-h="24">24 ч</button><button class="seg-btn" data-h="48">48 ч</button></div>
          <button class="btn btn-ghost btn-sm" data-table-toggle aria-pressed="false">${icon("table")}Таблица</button>
        </div>
      </div>
      <div class="chart-legend" data-legend></div>
      <div class="chart-host" data-history><div class="skeleton" style="height:280px"></div></div>
      <div data-table hidden></div>
    </section>
    <section class="room-group"><div class="room-group-head"><h2>${icon("thermo")}Термостаты по комнатам</h2><span class="muted">Тяните ручку на шкале или нажимайте − / +</span></div><div class="dev-grid" data-grid="thermo"></div></section>
    <section class="room-group"><div class="room-group-head"><h2>${icon("wind")}Очистка воздуха</h2></div><div class="dev-grid" data-grid="air"></div></section>`;
    const cards = new Map();
    const mount = (key, types) => {
        const grid = qs(`[data-grid="${key}"]`, root);
        store.list((d) => types.includes(d.type)).forEach((d) => {
            const card = createDeviceCard(d);
            cards.set(d.id, card);
            grid.appendChild(card);
        });
    };
    mount("thermo", ["thermostat"]);
    mount("air", ["purifier"]);
    cards.forEach((card, id) => {
        if (store.devices.get(id)?.type !== "thermostat")
            return;
        const box = document.createElement("div");
        box.className = "dev-spark";
        box.dataset.spark = String(id);
        box.innerHTML = `<div class="ds-head"><span>${icon("history")}За сутки</span><span data-ds-range>—</span></div><div class="ds-chart"></div>`;
        qs(".dev-controls", card)?.appendChild(box);
    });
    let metric = "temperature";
    let hours = 24;
    let history = [];
    const hidden = new Set();
    let disconnect = null;
    const cache = new Map();
    const chartBox = qs("[data-history]", root);
    const legend = qs("[data-legend]", root);
    const air = () => history.filter((s) => !s.floor);
    const colorOf = (id) => {
        const order = history.filter((s) => !s.floor).map((s) => s.device_id).sort((a, b) => a - b);
        return SERIES[Math.max(0, order.indexOf(id)) % SERIES.length];
    };
    const drawHistory = () => {
        disconnect?.();
        const unit = metric === "temperature" ? "°" : "%";
        const series = air().map((s) => ({
            key: String(s.device_id),
            name: s.room_name,
            color: colorOf(s.device_id),
            points: s.points.map((p) => ({ t: new Date(p.t).getTime(), v: metric === "temperature" ? p.temperature : p.humidity })),
        }));
        qs("[data-h-title]", root).textContent = metric === "temperature" ? "История температуры" : "История влажности";
        legend.innerHTML = series
            .map((s) => `<button class="lg-item${hidden.has(s.key) ? " off" : ""}" data-key="${s.key}" aria-pressed="${!hidden.has(s.key)}"><i style="background:${s.color}"></i>${esc(s.name)}</button>`)
            .join("");
        disconnect = lineChart(chartBox, series, { unit, height: 290, digits: metric === "temperature" ? 1 : 0, hidden });
    };
    const drawSparks = (list) => {
        list.forEach((s) => {
            const box = qs(`[data-spark="${s.device_id}"]`, root);
            if (!box)
                return;
            const target = s.points.length ? s.points[s.points.length - 1].target : undefined;
            sparkline(qs(".ds-chart", box), s.points.map((p) => ({ t: new Date(p.t).getTime(), v: p.temperature })), { unit: "°", target });
            qs("[data-ds-range]", box).textContent = `мин ${fmt(s.min)}° · макс ${fmt(s.max)}°`;
        });
    };
    const loadHistory = async (force = false) => {
        try {
            if (force || !cache.has(hours))
                cache.set(hours, await api.climateHistory(hours));
            history = cache.get(hours);
            drawHistory();
            if (hours === 24)
                drawSparks(history);
            else if (force || !cache.has(24)) {
                cache.set(24, await api.climateHistory(24));
                drawSparks(cache.get(24));
            }
        }
        catch {
            chartBox.innerHTML = `<div class="empty">${icon("alert")}<div>Не удалось загрузить историю климата</div></div>`;
        }
    };
    qs("[data-metric]", root).addEventListener("click", (e) => {
        const btn = e.target.closest("[data-m]");
        if (!btn)
            return;
        metric = btn.dataset.m;
        qsa("[data-m]", root).forEach((b) => b.classList.toggle("active", b === btn));
        drawHistory();
    });
    qs("[data-hours]", root).addEventListener("click", (e) => {
        const btn = e.target.closest("[data-h]");
        if (!btn)
            return;
        hours = Number(btn.dataset.h);
        qsa("[data-h]", root).forEach((b) => b.classList.toggle("active", b === btn));
        loadHistory();
    });
    legend.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-key]");
        if (!btn || !btn.dataset.key)
            return;
        const key = btn.dataset.key;
        if (hidden.has(key))
            hidden.delete(key);
        else if (hidden.size < air().length - 1)
            hidden.add(key);
        drawHistory();
    });
    bindTableToggle(qs('[data-card="history"]', root), () => {
        const unit = metric === "temperature" ? "°" : "%";
        const pick = (p) => (metric === "temperature" ? p.temperature : p.humidity);
        return tableHtml(["Комната", `Сейчас, ${unit}`, `Мин, ${unit}`, `Макс, ${unit}`, `Среднее, ${unit}`, "Цель, °"], history.map((s) => {
            const vals = s.points.map(pick);
            const last = s.points[s.points.length - 1];
            return [
                s.room_name + (s.floor ? " (тёплый пол)" : ""),
                last ? pick(last) : "—",
                vals.length ? Math.min(...vals) : "—",
                vals.length ? Math.max(...vals) : "—",
                vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : "—",
                last ? last.target : "—",
            ];
        }));
    });
    loadHistory();
    let ticks = 0;
    store.onTick(() => {
        ticks += 1;
        if (ticks % 24 === 0) {
            cache.clear();
            loadHistory(true);
        }
    });
    const summary = () => {
        const zones = store.list((d) => d.type === "thermostat" && d.name !== "Тёплый пол");
        if (zones.length) {
            qs("[data-v='avg']", root).textContent = formatTemp(zones.reduce((s, d) => s + Number(d.state.current), 0) / zones.length);
            qs("[data-v='hum']", root).textContent = `${Math.round(zones.reduce((s, d) => s + Number(d.state.humidity), 0) / zones.length)}%`;
        }
        const purifier = store.list((d) => d.type === "purifier")[0];
        if (purifier)
            qs("[data-v='aqi']", root).textContent = `AQI ${purifier.state.aqi}`;
    };
    summary();
    api
        .dashboard()
        .then((d) => (qs("[data-v='out']", root).textContent = `${d.outside_temp > 0 ? "+" : ""}${String(d.outside_temp).replace(".", ",")}°`))
        .catch(() => undefined);
    root.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-preset]");
        if (!btn)
            return;
        const preset = btn.dataset.preset;
        if (preset === "off")
            store.bulk({ type: "thermostat", room: "*" }, { mode: "off" }, "Климат во всём доме выключен");
        else {
            const target = preset === "eco" ? 19 : preset === "warm" ? 24 : 22;
            store.bulk({ type: "thermostat", room: "*" }, { mode: "auto", target }, `Во всём доме установлено ${target}°`);
        }
    });
    store.onDevices((changed) => {
        changed.forEach((d) => {
            const card = cards.get(d.id);
            if (card)
                updateDeviceCard(card, d);
        });
        summary();
    });
    return () => disconnect?.();
}
