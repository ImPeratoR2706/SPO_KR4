import { deviceColor, isActive, lightColor, quickToggle, statusText } from "../deviceInfo.js";
import { iconInner, TYPE_ICON } from "../icons.js";
import { store } from "../store.js";
import { clamp, esc, formatTemp, hexToRgb, qs, qsa, rgbCss, tempTint } from "../utils.js";
let uid = 0;
export function planBounds(rooms) {
    if (!rooms.length)
        return { x: 0, y: 0, w: 1000, h: 620 };
    const x = Math.min(...rooms.map((r) => r.plan_x));
    const y = Math.min(...rooms.map((r) => r.plan_y));
    const x2 = Math.max(...rooms.map((r) => r.plan_x + r.plan_w));
    const y2 = Math.max(...rooms.map((r) => r.plan_y + r.plan_h));
    return { x, y, w: x2 - x, h: y2 - y };
}
export function entranceRoom(rooms) {
    return rooms.find((r) => r.slug === "hallway") ?? rooms.find((r) => r.icon === "door");
}
export function autoSpot(room, index) {
    const perRow = Math.max(1, Math.floor((room.plan_w - 30) / 50));
    const rows = Math.max(1, Math.floor((room.plan_h - 112) / 50) + 1);
    const i = index % (perRow * rows);
    return [room.plan_x + 40 + (i % perRow) * 50, room.plan_y + 112 + Math.floor(i / perRow) * 50];
}
export function devicePoint(room, device, index) {
    if (device.plan_x !== null && device.plan_y !== null && device.plan_x !== undefined && device.plan_y !== undefined) {
        return [device.plan_x, device.plan_y];
    }
    return autoSpot(room, index);
}
function robotRoute(rooms) {
    const sorted = [...rooms].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    const path = [];
    for (const r of sorted) {
        const left = r.plan_x + Math.min(50, r.plan_w / 3);
        const right = r.plan_x + r.plan_w - Math.min(50, r.plan_w / 3);
        const top = r.plan_y + Math.min(r.plan_h * 0.4, 110);
        const bottom = r.plan_y + r.plan_h - Math.min(45, r.plan_h / 4);
        path.push([r.plan_x + r.plan_w / 2, r.plan_y + r.plan_h / 2], [left, top], [right, top], [right, bottom], [left, bottom]);
    }
    return path.length ? path : [[500, 300]];
}
function dockPoint(rooms) {
    const room = entranceRoom(rooms) ?? rooms[0];
    if (!room)
        return [40, 40];
    return [room.plan_x + Math.min(42, room.plan_w / 4), room.plan_y + room.plan_h - 32];
}
function parseColor(css) {
    if (css.startsWith("#"))
        return hexToRgb(css);
    const m = css.match(/\d+/g);
    return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [255, 210, 122];
}
export class FloorPlan {
    constructor(container, rooms, opts = {}) {
        this.selected = null;
        this.id = ++uid;
        this.preview = false;
        this.devices = [];
        this.robotIndex = 0;
        this.robotMode = "docked";
        this.trail = [];
        this.raf = 0;
        this.last = 0;
        this.trailClock = 0;
        this.root = container;
        this.rooms = rooms;
        this.opts = { interactive: true, ...opts };
        this.route = robotRoute(rooms);
        this.dock = dockPoint(rooms);
        this.robotPos = [...this.dock];
        this.render();
        this.raf = requestAnimationFrame((t) => this.frame(t));
    }
    render() {
        const defs = this.rooms
            .map((r) => `<radialGradient id="glow-${r.slug}-${this.id}" cx="50%" cy="45%" r="70%"><stop class="pl-glow-stop" offset="0" stop-color="#ffd27a" stop-opacity="0.95"/><stop class="pl-glow-stop" offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>`)
            .join("");
        const rooms = this.rooms
            .map((r) => {
            const { plan_x: x, plan_y: y, plan_w: w, plan_h: h } = r;
            return `<g class="pl-room" data-room="${r.slug}">
          <rect class="pl-floor" x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>
          <rect class="pl-grid" x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#plan-grid-${this.id})"/>
          <rect class="pl-tint" x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent" opacity="0"/>
          <rect class="pl-glow" x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#glow-${r.slug}-${this.id})" opacity="0"/>
          <rect class="pl-outline" x="${x + 6}" y="${y + 6}" width="${w - 12}" height="${h - 12}" rx="10"/>
          <text class="pl-name" x="${x + 22}" y="${y + 42}">${esc(r.name)}</text>
          <text class="pl-meta" x="${x + 22}" y="${y + 70}">—</text>
          <g class="pl-curtains"></g>
          <g class="pl-devs"></g>
        </g>`;
        })
            .join("");
        const walls = this.rooms.map((r) => `<rect class="pl-wall" x="${r.plan_x}" y="${r.plan_y}" width="${r.plan_w}" height="${r.plan_h}"/>`).join("");
        const outer = this.rooms
            .map((r) => `<rect x="${r.plan_x}" y="${r.plan_y}" width="${r.plan_w}" height="${r.plan_h}" fill="none" stroke="var(--plan-wall)" stroke-width="16" rx="4"/>`)
            .join("");
        const b = planBounds(this.rooms);
        const hall = entranceRoom(this.rooms);
        const doorX = hall ? hall.plan_x + Math.max(16, Math.min(hall.plan_w * 0.3, hall.plan_w - 130)) : 300;
        const doorY = hall ? hall.plan_y + hall.plan_h : 620;
        const door = hall
            ? `<g class="pl-door">
          <line class="pl-door-gap" x1="${doorX}" y1="${doorY}" x2="${doorX + 64}" y2="${doorY}"/>
          <path class="pl-door-arc" d="M ${doorX + 64} ${doorY} A 64 64 0 0 0 ${doorX} ${doorY - 64}"/>
          <g transform="translate(${doorX} ${doorY})"><line class="pl-door-leaf" x1="0" y1="0" x2="64" y2="0" style="transform-box: fill-box; transform-origin: 0 50%;"/></g>
          <g class="pl-lock" transform="translate(${doorX + 96} ${doorY - 24})"><circle r="15" fill="var(--good)"/><svg x="-9" y="-9" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="pl-lock-ico">${iconInner("lock")}</svg></g>
        </g>`
            : "";
        this.root.innerHTML = `<div class="plan-wrap">
      <svg class="plan-svg" viewBox="${b.x - 30} ${b.y - 30} ${b.w + 60} ${b.h + 60}" role="img" aria-label="Интерактивный план дома">
        <defs>
          <pattern id="plan-grid-${this.id}" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="var(--plan-grid)" stroke-width="1.5"/></pattern>
          ${defs}
        </defs>
        <rect class="pl-alarm" x="${b.x - 18}" y="${b.y - 18}" width="${b.w + 36}" height="${b.h + 36}" rx="22"/>
        ${outer}
        ${rooms}
        <polyline class="pl-trail" points=""/>
        ${walls}
        ${door}
        <g class="pl-leak" style="display:none"><circle class="pl-drop" r="5" cx="0" cy="0"/><circle class="pl-drop" r="4" cx="-12" cy="4"/><circle class="pl-drop" r="4" cx="12" cy="2"/></g>
        <g class="pl-robot" transform="translate(${this.dock[0]} ${this.dock[1]})"><circle class="body" r="19"/><circle class="eye" r="5" cx="0" cy="-8"/></g>
      </svg>
      <div class="plan-tooltip"></div>
    </div>`;
        this.bind();
    }
    bind() {
        const svg = qs("svg", this.root);
        const tip = qs(".plan-tooltip", this.root);
        svg.addEventListener("click", (e) => {
            const target = e.target;
            const dot = target.closest(".pl-dev");
            const room = target.closest(".pl-room");
            if (dot && this.opts.interactive && !this.preview) {
                const device = store.devices.get(Number(dot.dataset.id));
                if (device) {
                    const patch = quickToggle(device);
                    if (patch)
                        store.control(device.id, patch);
                }
            }
            if (room && room.dataset.room) {
                this.select(room.dataset.room);
                this.opts.onSelect?.(room.dataset.room);
            }
        });
        svg.addEventListener("pointermove", (e) => {
            const dot = e.target.closest(".pl-dev");
            if (!dot) {
                tip.classList.remove("show");
                return;
            }
            const device = this.devices.find((d) => d.id === Number(dot.dataset.id));
            if (!device)
                return;
            const wrap = this.root.getBoundingClientRect();
            const r = dot.getBoundingClientRect();
            tip.style.left = `${r.left - wrap.left + r.width / 2}px`;
            tip.style.top = `${r.top - wrap.top}px`;
            const hint = this.preview ? "" : quickToggle(device) ? '<span class="muted">Нажмите, чтобы переключить</span>' : "";
            tip.innerHTML = `<b>${esc(device.name)}</b>${esc(statusText(device))}<br>${hint}`;
            tip.classList.add("show");
        });
        svg.addEventListener("pointerleave", () => tip.classList.remove("show"));
    }
    select(slug) {
        this.selected = slug;
        qsa(".pl-room", this.root).forEach((g) => g.classList.toggle("selected", g.dataset.room === slug));
    }
    setPreview(on) {
        this.preview = on;
        qs("svg", this.root)?.classList.toggle("plan-preview", on);
    }
    update(devices) {
        this.devices = devices;
        const theme = document.documentElement.getAttribute("data-theme");
        for (const room of this.rooms) {
            const g = qs(`.pl-room[data-room="${room.slug}"]`, this.root);
            if (!g)
                continue;
            const inRoom = devices.filter((d) => d.room === room.slug);
            const lights = inRoom.filter((d) => d.type === "light");
            const onLights = lights.filter((d) => d.state.on && d.is_online);
            let level = 0;
            let rgb = [0, 0, 0];
            let weight = 0;
            for (const l of onLights) {
                const b = (l.state.brightness ?? 100) / 100;
                level += b * 0.75;
                const c = parseColor(lightColor(l));
                rgb = [rgb[0] + c[0] * b, rgb[1] + c[1] * b, rgb[2] + c[2] * b];
                weight += b;
            }
            const color = weight ? rgbCss([Math.round(rgb[0] / weight), Math.round(rgb[1] / weight), Math.round(rgb[2] / weight)]) : "#ffd27a";
            const glow = qs(".pl-glow", g);
            if (glow)
                glow.setAttribute("opacity", String(clamp(level, 0, 1) * (theme === "light" ? 0.75 : 0.9)));
            qsa(`#glow-${room.slug}-${this.id} .pl-glow-stop`, this.root).forEach((s) => s.setAttribute("stop-color", color));
            const thermo = inRoom.find((d) => d.type === "thermostat");
            const temp = thermo ? Number(thermo.state.current) : null;
            const tint = tempTint(temp);
            const tintRect = qs(".pl-tint", g);
            if (tintRect) {
                tintRect.setAttribute("fill", tint.color);
                tintRect.setAttribute("opacity", String(tint.opacity));
            }
            const meta = qs(".pl-meta", g);
            if (meta)
                meta.textContent = thermo ? `${formatTemp(temp)}  ·  свет ${onLights.length}/${lights.length}` : `свет ${onLights.length}/${lights.length}`;
            this.renderCurtains(g, room, inRoom.find((d) => d.type === "curtains"));
            this.renderDots(g, room, inRoom);
        }
        this.updateDoor(devices.find((d) => d.type === "lock"));
        this.updateAlarm(devices.find((d) => d.type === "alarm"));
        this.updateLeak(devices.find((d) => d.type === "water"));
        this.updateRobot(devices.find((d) => d.type === "vacuum"));
    }
    renderCurtains(g, room, curtains) {
        const box = qs(".pl-curtains", g);
        if (!box)
            return;
        if (!curtains) {
            box.innerHTML = "";
            return;
        }
        const { plan_x: x, plan_y: y, plan_w: w } = room;
        if (!box.firstElementChild) {
            const x1 = x + w * 0.22;
            const half = w * 0.28;
            box.innerHTML = `<line class="pl-window" x1="${x1}" y1="${y}" x2="${x1 + half * 2}" y2="${y}"/>
        <rect class="pl-curtain left" x="${x1}" y="${y + 7}" width="${half}" height="11" rx="3"/>
        <rect class="pl-curtain right" x="${x1 + half}" y="${y + 7}" width="${half}" height="11" rx="3"/>`;
        }
        const pos = clamp(Number(curtains.state.position ?? 0), 0, 100) / 100;
        qsa(".pl-curtain", box).forEach((c) => (c.style.transform = `scaleX(${1 - pos * 0.88})`));
    }
    renderDots(g, room, devices) {
        const box = qs(".pl-devs", g);
        if (!box)
            return;
        const visible = devices.filter((d) => d.type !== "curtains");
        const key = visible.map((d) => `${d.id}:${d.plan_x ?? ""}:${d.plan_y ?? ""}`).join(",");
        if (box.dataset.key !== key) {
            box.dataset.key = key;
            box.innerHTML = visible
                .map((d, i) => {
                const [cx, cy] = devicePoint(room, d, i);
                return `<g class="pl-dev" data-id="${d.id}" transform="translate(${cx} ${cy})"><circle class="ring" r="20"/><svg class="ico" x="-11" y="-11" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${iconInner(TYPE_ICON[d.type])}</svg></g>`;
            })
                .join("");
        }
        for (const d of visible) {
            const dot = qs(`.pl-dev[data-id="${d.id}"]`, box);
            if (!dot)
                continue;
            dot.classList.toggle("on", isActive(d) && d.is_online);
            dot.style.setProperty("--c", deviceColor(d));
        }
    }
    updateDoor(lock) {
        const leaf = qs(".pl-door-leaf", this.root);
        const badge = qs(".pl-lock", this.root);
        if (!lock || !leaf || !badge)
            return;
        const locked = !!lock.state.locked;
        leaf.style.transform = locked ? "rotate(0deg)" : "rotate(-72deg)";
        const circle = badge.querySelector("circle");
        if (circle)
            circle.setAttribute("fill", locked ? "var(--good)" : "var(--warn)");
        const ico = badge.querySelector(".pl-lock-ico");
        if (ico)
            ico.innerHTML = iconInner(locked ? "lock" : "unlock");
    }
    updateAlarm(alarm) {
        const rect = qs(".pl-alarm", this.root);
        if (!rect)
            return;
        rect.classList.toggle("armed", !!alarm && alarm.state.mode !== "off");
        rect.classList.toggle("triggered", !!alarm && !!alarm.state.triggered);
    }
    updateLeak(water) {
        const leak = qs(".pl-leak", this.root);
        if (!leak)
            return;
        if (!water || !water.state.leak) {
            leak.style.display = "none";
            return;
        }
        const dot = qs(`.pl-dev[data-id="${water.id}"]`, this.root);
        const t = dot?.getAttribute("transform")?.match(/[-\d.]+/g);
        if (t)
            leak.setAttribute("transform", `translate(${Number(t[0])} ${Number(t[1]) + 46})`);
        leak.style.display = "";
    }
    updateRobot(vacuum) {
        const status = vacuum?.state.status ?? "docked";
        this.robotMode = status;
        qs(".pl-robot", this.root)?.classList.toggle("cleaning", status === "cleaning");
        if (status === "docked") {
            this.trail = [];
            this.robotPos = [...this.dock];
        }
    }
    frame(time) {
        const dt = this.last ? Math.min(0.1, (time - this.last) / 1000) : 0;
        this.last = time;
        const robot = qs(".pl-robot", this.root);
        if (robot) {
            let target = null;
            if (this.robotMode === "cleaning")
                target = this.route[this.robotIndex % this.route.length];
            else if (this.robotMode === "returning")
                target = this.dock;
            if (target) {
                const dx = target[0] - this.robotPos[0];
                const dy = target[1] - this.robotPos[1];
                const dist = Math.hypot(dx, dy);
                const step = 70 * dt;
                if (dist <= step) {
                    this.robotPos = [target[0], target[1]];
                    if (this.robotMode === "cleaning")
                        this.robotIndex = (this.robotIndex + 1) % this.route.length;
                }
                else {
                    this.robotPos = [this.robotPos[0] + (dx / dist) * step, this.robotPos[1] + (dy / dist) * step];
                }
                const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
                robot.setAttribute("transform", `translate(${this.robotPos[0].toFixed(1)} ${this.robotPos[1].toFixed(1)}) rotate(${angle.toFixed(0)})`);
                this.trailClock += dt;
                if (this.robotMode === "cleaning" && this.trailClock > 0.2) {
                    this.trailClock = 0;
                    this.trail.push([this.robotPos[0], this.robotPos[1]]);
                    if (this.trail.length > 90)
                        this.trail.shift();
                }
            }
            else {
                robot.setAttribute("transform", `translate(${this.dock[0]} ${this.dock[1]})`);
            }
            const trail = qs(".pl-trail", this.root);
            if (trail)
                trail.setAttribute("points", this.trail.map((p) => `${p[0].toFixed(0)},${p[1].toFixed(0)}`).join(" "));
        }
        this.raf = requestAnimationFrame((t) => this.frame(t));
    }
    destroy() {
        cancelAnimationFrame(this.raf);
    }
}
