import { api, ApiError } from "../api.js";
import { FloorPlan } from "../components/floorPlan.js";
import { RoomPanel } from "../components/roomPanel.js";
import { skySvg, updateSky } from "../components/sky.js";
import { Slideshow } from "../components/slideshow.js";
import { TimeMachine } from "../components/timeMachine.js";
import { estimatePower } from "../deviceInfo.js";
import { icon, ROOM_ICON, SCENE_ICON } from "../icons.js";
import { store } from "../store.js";
import { toast } from "../ui.js";
import { animateNumber, esc, formatTemp, greeting, hourLabel, nowHour, qs, relTime, ripple } from "../utils.js";
const EVENT_ICON = { info: "info", success: "check", warning: "alert", danger: "alert" };
const SOURCE_LABEL = { user: "Пользователь", scene: "Сценарий", automation: "Расписание", system: "Система", assistant: "Помощник" };
export function eventRow(e, isNew = false) {
    const who = e.user_name ? ` · ${esc(e.user_name)}` : "";
    return `<div class="feed-item${isNew ? " new" : ""}" data-eid="${e.id}"><div class="feed-ico ${e.kind}">${icon(EVENT_ICON[e.kind] || "info")}</div><div class="grow"><div class="feed-msg">${esc(e.message)}</div><div class="feed-meta">${relTime(e.created_at)} · ${SOURCE_LABEL[e.source] || e.source}${who}</div></div></div>`;
}
function litRooms(devices) {
    return new Set(devices.filter((d) => d.type === "light" && d.state.on).map((d) => d.room));
}
export async function renderDashboard(root) {
    const firstName = (store.user?.full_name || "").split(" ")[0];
    const today = new Date().toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });
    const lights = store.list((d) => d.type === "light").length;
    root.innerHTML = `
  <section class="hero">
    <div class="hero-sky" data-sky>${skySvg()}</div>
    <div class="hero-content">
      <div><div class="hero-greet">${esc(today)}</div><h1 data-hello></h1><p class="hero-sub" data-hero-sub></p></div>
      <div class="hero-weather"><div class="big" data-out>—</div><div class="small">на улице · <span data-phase>—</span></div></div>
    </div>
    <div data-tm></div>
  </section>
  <section class="stats">
    <div class="card stat" style="--c: var(--light)"><div class="stat-ico glow">${icon("bulb")}</div><div class="grow"><div class="stat-label">Освещение</div><div class="stat-value"><span data-s="lights">0</span><small> из ${lights}</small></div><div class="stat-sub" data-s="lights-sub"></div></div></div>
    <div class="card stat" style="--c: var(--heat)"><div class="stat-ico">${icon("thermo")}</div><div class="grow"><div class="stat-label">Температура в доме</div><div class="stat-value"><span data-s="temp">—</span></div><div class="stat-sub" data-s="temp-sub"></div></div></div>
    <a class="card stat stat-link" href="#/energy" style="--c: var(--accent-2)"><div class="stat-ico glow">${icon("zap")}</div><div class="grow"><div class="stat-label">Потребление сейчас</div><div class="stat-value"><span data-s="power">0</span><small> кВт</small></div><div class="stat-sub" data-s="power-sub"></div></div><span class="stat-go">${icon("chevronRight")}</span></a>
    <div class="card stat" data-s="sec-card" style="--c: var(--good)"><div class="stat-ico">${icon("shield")}</div><div class="grow"><div class="stat-label">Безопасность</div><div class="stat-value" style="font-size:1.2rem" data-s="sec">—</div><div class="stat-sub" data-s="sec-sub"></div></div></div>
  </section>
  <section class="dash-grid">
    <div class="card plan-card">
      <div class="card-head"><h2>${icon("home2")}Живой план дома</h2><span class="badge good" data-plan-mode><span class="dot"></span>В реальном времени</span></div>
      <div data-plan></div>
      <div class="plan-legend"><span><i style="background:#ffd27a"></i>Горит свет</span><span><i style="background:var(--heat);opacity:.6"></i>Тепло</span><span><i style="background:var(--cool);opacity:.6"></i>Прохладно</span><span><i style="background:var(--accent)"></i>Устройство работает</span><span>${icon("info")}Нажмите на устройство на плане, чтобы переключить его</span></div>
      <div class="room-chips" data-rooms>${store.rooms
        .map((r) => `<button class="room-chip" data-room="${r.slug}"><span class="rc-ico">${icon(ROOM_ICON[r.icon] || "room")}</span><span class="grow"><div class="rc-name">${esc(r.name)}</div><div class="rc-meta" data-rc="${r.slug}">—</div></span></button>`)
        .join("")}</div>
    </div>
    <div class="card" data-panel></div>
  </section>
  <section class="card">
    <div class="card-head"><h2>${icon("sparkles")}Сценарии</h2><a class="btn btn-ghost btn-sm" href="#/automation">${icon("clock")}Сценарии и расписания</a></div>
    <div class="scenes" data-scenes><div class="skeleton"></div></div>
  </section>
  <section class="two-col">
    <div class="card slideshow"><div class="card-head ss-head" style="margin:0"><h2>${icon("image")}Наш дом</h2><span class="muted">Фотогалерея</span></div><div data-slides></div></div>
    <div class="card"><div class="card-head"><h2>${icon("list")}Последние события</h2><a class="btn btn-ghost btn-sm" href="#/events">Весь журнал</a></div><div class="feed" data-feed></div></div>
  </section>`;
    const sky = qs("[data-sky]", root);
    const planBox = qs("[data-plan]", root);
    const panelBox = qs("[data-panel]", root);
    let preview = null;
    let previewHour = nowHour();
    const panel = new RoomPanel(panelBox);
    const chips = qs("[data-rooms]", root);
    const markChip = (slug) => chips.querySelectorAll(".room-chip").forEach((c) => c.classList.toggle("active", c.dataset.room === slug));
    const plan = new FloorPlan(planBox, store.rooms, {
        onSelect: (slug) => {
            markChip(slug);
            panel.show(slug, preview ? preview.devices : store.list(), !!preview, previewHour);
        },
    });
    const firstRoom = store.rooms[0]?.slug ?? "living";
    plan.select(firstRoom);
    markChip(firstRoom);
    panel.show(firstRoom, store.list(), false);
    chips.addEventListener("click", (e) => {
        const chip = e.target.closest(".room-chip");
        if (!chip || !chip.dataset.room)
            return;
        plan.select(chip.dataset.room);
        markChip(chip.dataset.room);
        panel.show(chip.dataset.room, preview ? preview.devices : store.list(), !!preview, previewHour);
    });
    const updateChips = (devices) => {
        for (const r of store.rooms) {
            const inRoom = devices.filter((d) => d.room === r.slug);
            const thermo = inRoom.find((d) => d.type === "thermostat");
            const ls = inRoom.filter((d) => d.type === "light");
            const on = ls.filter((d) => d.state.on).length;
            const meta = qs(`[data-rc="${r.slug}"]`, chips);
            if (meta)
                meta.textContent = `${thermo ? formatTemp(Number(thermo.state.current)) + " · " : ""}свет ${on}/${ls.length}`;
            chips.querySelector(`.room-chip[data-room="${r.slug}"]`)?.classList.toggle("lit", on > 0);
        }
    };
    const updateStats = () => {
        const devices = store.list();
        const ls = devices.filter((d) => d.type === "light");
        const on = ls.filter((d) => d.state.on);
        animateNumber(qs('[data-s="lights"]', root), on.length);
        const rooms = new Set(on.map((d) => d.room_name));
        qs('[data-s="lights-sub"]', root).textContent = rooms.size ? `Горит: ${Array.from(rooms).slice(0, 3).join(", ")}` : "Весь свет выключен";
        const climate = devices.filter((d) => d.type === "thermostat" && d.name !== "Тёплый пол");
        const avg = climate.length ? climate.reduce((s, d) => s + Number(d.state.current), 0) / climate.length : null;
        const hum = climate.length ? Math.round(climate.reduce((s, d) => s + Number(d.state.humidity), 0) / climate.length) : null;
        const tempEl = qs('[data-s="temp"]', root);
        if (avg !== null)
            animateNumber(tempEl, avg, 1, "°");
        qs('[data-s="temp-sub"]', root).textContent = hum !== null ? `Влажность ${hum}% · ${climate.length} зон климата` : "";
        const power = devices.reduce((s, d) => s + estimatePower(d), 0);
        animateNumber(qs('[data-s="power"]', root), power / 1000, 2);
        const top = devices.slice().sort((a, b) => estimatePower(b) - estimatePower(a))[0];
        qs('[data-s="power-sub"]', root).textContent = top && estimatePower(top) > 50 ? `Больше всего: ${top.name}` : "Дом в экономном режиме";
        const lock = devices.find((d) => d.type === "lock");
        const alarm = devices.find((d) => d.type === "alarm");
        const water = devices.find((d) => d.type === "water");
        const triggered = !!alarm?.state.triggered;
        const leak = !!water?.state.leak;
        const armed = alarm && alarm.state.mode !== "off";
        const card = qs('[data-s="sec-card"]', root);
        card.style.setProperty("--c", triggered || leak ? "var(--danger)" : armed ? "var(--good)" : "var(--warn)");
        qs('[data-s="sec"]', root).textContent = triggered ? "Тревога!" : leak ? "Протечка!" : armed ? "Под охраной" : "Охрана снята";
        qs('[data-s="sec-sub"]', root).textContent = `${lock?.state.locked ? "Дверь заперта" : "Дверь открыта"} · ${leak ? "кран перекрыт" : "протечек нет"}`;
        qs(".stat-ico", card)?.classList.toggle("glow", triggered || leak);
    };
    const refreshView = () => {
        const devices = preview ? preview.devices : store.list();
        const hour = preview ? previewHour : nowHour();
        plan.setPreview(!!preview);
        plan.update(devices);
        updateChips(devices);
        panel.setPreview(!!preview, previewHour, devices);
        updateSky(sky, hour, litRooms(devices));
        const on = devices.filter((d) => d.type === "light" && d.state.on).length;
        const hello = qs("[data-hello]", root);
        hello.textContent = `${greeting(hour)}, ${firstName}`;
        const climate = devices.filter((d) => d.type === "thermostat" && d.name !== "Тёплый пол");
        const avg = climate.length ? climate.reduce((s, d) => s + Number(d.state.current), 0) / climate.length : null;
        qs("[data-hero-sub]", root).textContent = preview
            ? `Так дом будет жить в ${hourLabel(previewHour)}: включено ламп — ${on}, в доме ${formatTemp(avg)}`
            : `Включено ламп — ${on}, в доме ${formatTemp(avg)}. Всё под контролем.`;
        const mode = qs("[data-plan-mode]", root);
        mode.className = `badge ${preview ? "warn" : "good"}`;
        mode.innerHTML = preview ? `<span class="dot"></span>Предпросмотр ${hourLabel(previewHour)}` : `<span class="dot"></span>В реальном времени`;
        if (preview) {
            qs("[data-out]", root).textContent = `${preview.outside_temp > 0 ? "+" : ""}${String(preview.outside_temp).replace(".", ",")}°`;
            qs("[data-phase]", root).textContent = preview.phase.toLowerCase();
        }
    };
    const tm = new TimeMachine(qs("[data-tm]", root), {
        onChange: (hour, data) => {
            previewHour = hour;
            preview = data;
            refreshView();
            if (!data)
                loadWeather();
        },
    });
    const loadWeather = async () => {
        try {
            const d = await api.dashboard();
            if (preview)
                return;
            qs("[data-out]", root).textContent = `${d.outside_temp > 0 ? "+" : ""}${String(d.outside_temp).replace(".", ",")}°`;
            qs("[data-phase]", root).textContent = d.phase.toLowerCase();
        }
        catch {
            return;
        }
    };
    let lastEvent = 0;
    const feed = qs("[data-feed]", root);
    const loadEvents = async () => {
        try {
            const events = await api.events(7);
            const first = lastEvent === 0;
            feed.innerHTML = events.length ? events.map((e) => eventRow(e, !first && e.id > lastEvent)).join("") : `<div class="empty">${icon("list")}<p>Событий пока нет</p></div>`;
            if (events.length)
                lastEvent = Math.max(lastEvent, events[0].id);
        }
        catch {
            return;
        }
    };
    const scenesBox = qs("[data-scenes]", root);
    const renderScenes = (scenes) => {
        scenesBox.innerHTML = scenes
            .map((s) => `<button class="scene" data-scene="${s.id}" style="--c:${esc(s.color)}"><span class="scene-ico">${icon(SCENE_ICON[s.icon] || "sparkles")}</span><span class="scene-name">${esc(s.name)}</span><span class="scene-desc">${esc(s.description)}</span></button>`)
            .join("");
    };
    scenesBox.addEventListener("click", async (e) => {
        const btn = e.target.closest("[data-scene]");
        if (!btn)
            return;
        ripple(btn, e);
        btn.classList.remove("running");
        void btn.offsetWidth;
        btn.classList.add("running");
        if (preview)
            tm.goLive();
        try {
            const res = await api.runScene(Number(btn.dataset.scene));
            store.upsert(res.devices);
            toast(`Сценарий «${res.scene}» запущен — изменено устройств: ${res.changed}`, "success");
            loadEvents();
        }
        catch (err) {
            toast(err instanceof ApiError ? err.message : "Не удалось запустить сценарий", "error");
        }
    });
    const slides = new Slideshow(qs("[data-slides]", root));
    store.onDevices(() => {
        updateStats();
        if (!preview)
            refreshView();
    });
    let ticks = 0;
    store.onTick(() => {
        loadEvents();
        if (++ticks % 12 === 0)
            loadWeather();
    });
    updateStats();
    refreshView();
    loadWeather();
    loadEvents();
    api.scenes().then(renderScenes).catch(() => (scenesBox.innerHTML = ""));
    return () => {
        tm.destroy();
        plan.destroy();
        slides.destroy();
    };
}
