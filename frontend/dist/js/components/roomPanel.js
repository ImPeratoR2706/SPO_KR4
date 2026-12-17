import { deviceColor, isActive, quickToggle, statusText, thermoTrend } from "../deviceInfo.js";
import { icon, ROOM_ICON, TYPE_ICON } from "../icons.js";
import { store } from "../store.js";
import { switchHtml } from "../ui.js";
import { esc, formatPower, formatTemp, hourLabel, isEditing, qs, qsa, setRangeFill } from "../utils.js";
export class RoomPanel {
    constructor(container) {
        this.slug = "";
        this.key = "";
        this.preview = false;
        this.previewHour = 0;
        this.el = container;
        this.bind();
    }
    show(slug, devices, preview, previewHour = 0) {
        this.slug = slug;
        this.preview = preview;
        this.previewHour = previewHour;
        this.key = "";
        this.update(devices);
    }
    setPreview(preview, hour, devices) {
        const changed = preview !== this.preview || (preview && hourLabel(hour) !== hourLabel(this.previewHour));
        this.preview = preview;
        this.previewHour = hour;
        if (changed)
            this.key = "";
        this.update(devices);
    }
    render(devices) {
        const room = store.rooms.find((r) => r.slug === this.slug);
        if (!room) {
            this.el.innerHTML = `<div class="empty">${icon("room")}<p>Выберите комнату на плане</p></div>`;
            return;
        }
        const lights = devices.filter((d) => d.type === "light");
        const thermo = devices.find((d) => d.type === "thermostat");
        const curtains = devices.filter((d) => d.type === "curtains");
        const other = devices.filter((d) => !["light", "thermostat", "curtains"].includes(d.type));
        const dis = this.preview ? "disabled" : "";
        let out = `<div class="room-panel">
      <div class="rp-head"><div class="rp-ico">${icon(ROOM_ICON[room.icon] || "room")}</div><div class="grow"><div class="eyebrow">Комната</div><h2>${esc(room.name)}</h2><div class="muted" data-rp="summary"></div></div></div>`;
        if (this.preview) {
            out += `<div class="rp-locked">${icon("eye")}<span>Так комната будет выглядеть в ${hourLabel(this.previewHour)} по расписанию. Нажмите «Сейчас», чтобы вернуться к управлению.</span></div>`;
        }
        if (lights.length) {
            out += `<div class="rp-sec"><div class="rp-sec-title"><span>Освещение</span>${switchHtml(false, `data-rp="all-lights" ${dis}`, "Весь свет в комнате")}</div>`;
            out += lights
                .map((l) => `<div class="rp-item" data-id="${l.id}"><div class="mini-ico">${icon("bulb")}</div><div class="grow"><div class="rp-item-name">${esc(l.name)}</div><input class="range warm" type="range" min="1" max="100" data-k="brightness" ${dis} aria-label="Яркость"></div>${switchHtml(false, `data-k="on" ${dis}`, l.name)}</div>`)
                .join("");
            out += `</div>`;
        }
        if (thermo) {
            out += `<div class="rp-sec" data-thermo="${thermo.id}"><div class="rp-sec-title"><span>Климат</span><span class="badge" data-v="mode"></span></div>
        <div class="rp-thermo"><button class="round-btn" data-act="temp" data-d="-0.5" ${dis} aria-label="Холоднее">${icon("minus")}</button><div class="temp"><span data-v="target"></span><small data-v="current"></small></div><button class="round-btn" data-act="temp" data-d="0.5" ${dis} aria-label="Теплее">${icon("plus")}</button></div></div>`;
        }
        if (curtains.length) {
            out += `<div class="rp-sec"><div class="rp-sec-title"><span>Шторы</span></div>`;
            out += curtains
                .map((c) => `<div class="rp-item" data-id="${c.id}"><div class="mini-ico">${icon("curtains")}</div><div class="grow"><div class="rp-item-name">${esc(c.name)}</div><input class="range" type="range" min="0" max="100" step="5" data-k="position" ${dis} aria-label="Положение штор"></div></div>`)
                .join("");
            out += `</div>`;
        }
        if (other.length) {
            out += `<div class="rp-sec"><div class="rp-sec-title"><span>Устройства</span></div>`;
            out += other
                .map((d) => {
                const toggle = quickToggle(d) !== null;
                return `<div class="rp-item" data-id="${d.id}"><div class="mini-ico">${icon(TYPE_ICON[d.type])}</div><div class="grow"><div class="rp-item-name">${esc(d.name)}</div><div class="rp-item-state"></div></div>${toggle ? `<button class="btn btn-ghost btn-sm" data-act="quick" ${dis}>${icon("power")}</button>` : ""}</div>`;
            })
                .join("");
            out += `</div>`;
        }
        out += `<a class="btn btn-ghost btn-block" href="#/devices?room=${room.slug}">${icon("grid")}Все устройства комнаты</a></div>`;
        this.el.innerHTML = out;
    }
    update(all) {
        const devices = all.filter((d) => d.room === this.slug);
        const key = devices.map((d) => `${d.id}:${d.type}:${d.name}`).join("|") + (this.preview ? `p${hourLabel(this.previewHour)}` : "");
        if (key !== this.key) {
            this.key = key;
            this.render(devices);
        }
        const lights = devices.filter((d) => d.type === "light");
        const onCount = lights.filter((l) => l.state.on).length;
        const power = devices.reduce((sum, d) => sum + (d.power || 0), 0);
        const summary = qs('[data-rp="summary"]', this.el);
        if (summary)
            summary.textContent = `${devices.length} устройств · свет ${onCount}/${lights.length} · ${formatPower(power)}`;
        const all_ = qs('[data-rp="all-lights"]', this.el);
        if (all_)
            all_.checked = onCount > 0;
        for (const d of devices) {
            const row = qs(`.rp-item[data-id="${d.id}"]`, this.el);
            if (row) {
                row.classList.toggle("on", isActive(d));
                row.style.setProperty("--c", deviceColor(d));
                const sw = qs('input[data-k="on"]', row);
                if (sw)
                    sw.checked = !!d.state.on;
                const key = d.type === "light" ? "brightness" : d.type === "curtains" ? "position" : "";
                const range = key ? qs(`input[data-k="${key}"]`, row) : null;
                if (range && !isEditing(range)) {
                    range.value = String(d.state[key]);
                    setRangeFill(range);
                }
                const st = qs(".rp-item-state", row);
                if (st)
                    st.textContent = statusText(d);
            }
            if (d.type === "thermostat") {
                const sec = qs(`[data-thermo="${d.id}"]`, this.el);
                if (!sec)
                    continue;
                const t = qs('[data-v="target"]', sec);
                if (t)
                    t.textContent = formatTemp(Number(d.state.target));
                const c = qs('[data-v="current"]', sec);
                if (c)
                    c.textContent = `сейчас ${formatTemp(Number(d.state.current))} · влажность ${d.state.humidity}%`;
                const m = qs('[data-v="mode"]', sec);
                if (m) {
                    const trend = thermoTrend(d);
                    m.className = `badge ${trend === "heat" ? "warn" : trend === "cool" ? "accent" : trend === "off" ? "" : "good"}`;
                    m.textContent = store.meta?.thermostat_modes[d.state.mode] ?? d.state.mode;
                }
            }
        }
    }
    bind() {
        this.el.addEventListener("change", (e) => {
            if (this.preview)
                return;
            const t = e.target;
            if (t.dataset.rp === "all-lights") {
                store.bulk({ type: "light", room: this.slug }, { on: t.checked });
                return;
            }
            const row = t.closest(".rp-item");
            if (!row || !t.dataset.k)
                return;
            const id = Number(row.dataset.id);
            if (t.dataset.k === "on")
                store.control(id, { on: t.checked });
            else if (t.dataset.k === "brightness")
                store.control(id, { brightness: Number(t.value), on: true });
            else if (t.dataset.k === "position")
                store.control(id, { position: Number(t.value) });
        });
        this.el.addEventListener("input", (e) => {
            const t = e.target;
            if (t.type === "range")
                setRangeFill(t);
        });
        this.el.addEventListener("click", (e) => {
            if (this.preview)
                return;
            const btn = e.target.closest("[data-act]");
            if (!btn)
                return;
            if (btn.dataset.act === "temp") {
                const sec = btn.closest("[data-thermo]");
                const d = sec ? store.devices.get(Number(sec.dataset.thermo)) : undefined;
                if (d)
                    store.control(d.id, { target: Math.min(30, Math.max(10, Number(d.state.target) + Number(btn.dataset.d))) });
            }
            if (btn.dataset.act === "quick") {
                const row = btn.closest(".rp-item");
                const d = row ? store.devices.get(Number(row.dataset.id)) : undefined;
                const patch = d ? quickToggle(d) : null;
                if (d && patch)
                    store.control(d.id, patch);
            }
        });
    }
    rows() {
        return qsa(".rp-item", this.el);
    }
}
