import { api, ApiError } from "../api.js";
import { icon, iconInner, ROOM_ICON, TYPE_ICON } from "../icons.js";
import { store } from "../store.js";
import { confirmDialog, toast } from "../ui.js";
import { esc, qs } from "../utils.js";
import { autoSpot } from "./floorPlan.js";
const SNAP = 10;
const MIN = 100;
const MAX_X = 2400;
const MAX_Y = 1600;
const ICONS = [
    ["sofa", "Гостиная"],
    ["kitchen", "Кухня"],
    ["bed", "Спальня"],
    ["desk", "Кабинет"],
    ["door", "Прихожая"],
    ["bath", "Ванная"],
    ["room", "Другое"],
];
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const snap = (v) => Math.round(v / SNAP) * SNAP;
const metres = (v) => (v / 100).toFixed(1).replace(".", ",");
function roomFrom(r) {
    return { id: r.id, slug: r.slug, name: r.name, icon: r.icon, x: r.plan_x, y: r.plan_y, w: r.plan_w, h: r.plan_h };
}
function deviceFrom(d) {
    return { id: d.id, name: d.name, type: d.type, roomId: d.room_id, x: d.plan_x, y: d.plan_y };
}
function overlaps(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
function inside(r, x, y) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
export class PlanEditor {
    constructor(root) {
        this.original = { rooms: [], devices: [] };
        this.rooms = [];
        this.devices = [];
        this.selectedRoom = null;
        this.selectedDevice = null;
        this.drag = null;
        this.view = { x: -40, y: -40, w: 1100, h: 700 };
        this.saving = false;
        this.root = root;
        this.reset();
        this.mount();
    }
    reset() {
        this.original = { rooms: store.rooms.map(roomFrom), devices: store.list().map(deviceFrom) };
        this.rooms = this.original.rooms.map((r) => ({ ...r }));
        this.devices = this.original.devices.map((d) => ({ ...d }));
        if (this.selectedRoom !== null && !this.rooms.some((r) => r.id === this.selectedRoom))
            this.selectedRoom = null;
        this.selectedDevice = null;
    }
    get dirty() {
        return JSON.stringify(this.rooms) !== JSON.stringify(this.original.rooms) || JSON.stringify(this.devices) !== JSON.stringify(this.original.devices);
    }
    conflicts() {
        const bad = new Set();
        this.rooms.forEach((a, i) => this.rooms.slice(i + 1).forEach((b) => {
            if (overlaps(a, b)) {
                bad.add(a.id);
                bad.add(b.id);
            }
        }));
        return bad;
    }
    roomDevices(roomId) {
        return this.devices.filter((d) => d.roomId === roomId && d.type !== "curtains");
    }
    position(d) {
        if (d.x !== null && d.y !== null)
            return [d.x, d.y];
        const room = this.rooms.find((r) => r.id === d.roomId);
        if (!room)
            return [0, 0];
        const index = this.roomDevices(room.id).indexOf(d);
        return autoSpot({ plan_x: room.x, plan_y: room.y, plan_w: room.w, plan_h: room.h }, Math.max(0, index));
    }
    fitView() {
        const right = Math.max(...this.rooms.map((r) => r.x + r.w), 0);
        const bottom = Math.max(...this.rooms.map((r) => r.y + r.h), 0);
        const w = Math.min(MAX_X + 80, Math.max(1000, right + 120));
        const h = Math.min(MAX_Y + 80, Math.max(w * 0.62, bottom + 120));
        this.view = { x: -40, y: -40, w: Math.max(w, h / 0.62), h };
    }
    mount() {
        this.root.innerHTML = `<div class="pe">
      <div class="pe-toolbar">
        <div class="row">
          <button class="btn btn-ghost btn-sm" data-pe="add">${icon("plus")}Добавить комнату</button>
          <button class="btn btn-ghost btn-sm" data-pe="fit">${icon("layout")}Показать весь план</button>
        </div>
        <div class="row">
          <span class="pe-status" data-pe-status></span>
          <button class="btn btn-ghost btn-sm" data-pe="undo">${icon("undo")}Отменить изменения</button>
          <button class="btn btn-primary btn-sm" data-pe="save">${icon("save")}Сохранить план</button>
        </div>
      </div>
      <div class="pe-body">
        <div class="pe-canvas">
          <svg class="pe-svg" role="application" aria-label="Редактор плана дома" tabindex="0">
            <defs>
              <pattern id="pe-grid-s" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" class="pe-grid-minor"/></pattern>
              <pattern id="pe-grid" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#pe-grid-s)"/><path d="M100 0H0V100" fill="none" class="pe-grid-major"/></pattern>
            </defs>
            <rect class="pe-bg" x="-2000" y="-2000" width="${MAX_X + 4000}" height="${MAX_Y + 4000}" fill="url(#pe-grid)"/>
            <g data-layer></g>
          </svg>
          <div class="pe-hint">${icon("move")}Тяните комнату, чтобы переместить, и уголки — чтобы изменить размер. Устройства можно перетаскивать между комнатами. Клетка — 1 м.</div>
        </div>
        <aside class="pe-side" data-side></aside>
      </div>
    </div>`;
        this.svg = qs(".pe-svg", this.root);
        this.layer = qs("[data-layer]", this.root);
        this.side = qs("[data-side]", this.root);
        this.fitView();
        this.bind();
        this.render();
    }
    point(e) {
        const pt = this.svg.createSVGPoint();
        pt.x = e.clientX;
        pt.y = e.clientY;
        const m = this.svg.getScreenCTM();
        const p = m ? pt.matrixTransform(m.inverse()) : pt;
        return { x: p.x, y: p.y };
    }
    bind() {
        this.svg.addEventListener("pointerdown", (e) => this.onDown(e));
        this.svg.addEventListener("pointermove", (e) => this.onMove(e));
        this.svg.addEventListener("pointerup", (e) => this.onUp(e));
        this.svg.addEventListener("pointercancel", (e) => this.onUp(e));
        this.svg.addEventListener("keydown", (e) => this.onKey(e));
        this.root.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-pe]");
            if (!btn)
                return;
            const action = btn.dataset.pe;
            if (action === "add")
                this.addRoom();
            else if (action === "fit") {
                this.fitView();
                this.render();
            }
            else if (action === "undo") {
                this.reset();
                this.fitView();
                this.render();
                toast("Изменения плана отменены", "info");
            }
            else if (action === "save")
                this.save();
            else if (action === "delete")
                this.deleteRoom();
            else if (action === "auto")
                this.autoPlace();
            else if (action === "icon" && btn.dataset.icon)
                this.setIcon(btn.dataset.icon);
            else if (action === "pick-device" && btn.dataset.id) {
                this.selectedDevice = Number(btn.dataset.id);
                this.render();
            }
        });
        this.side.addEventListener("input", (e) => {
            const t = e.target;
            const room = this.current();
            if (!room)
                return;
            if (t.dataset.field === "name") {
                room.name = t.value.trimStart().slice(0, 80);
                this.renderCanvas();
                this.renderStatus();
            }
            else if (t.dataset.field && ["x", "y", "w", "h"].includes(t.dataset.field)) {
                const v = Math.round(Number(t.value.replace(",", ".")) * 100);
                if (!Number.isFinite(v))
                    return;
                const key = t.dataset.field;
                const prev = { ...room };
                room[key] = key === "w" || key === "h" ? Math.max(MIN, snap(v)) : Math.max(0, snap(v));
                room.w = Math.min(room.w, MAX_X - room.x);
                room.h = Math.min(room.h, MAX_Y - room.y);
                this.afterRoomChange(room, prev);
                this.renderCanvas();
                this.renderStatus();
            }
        });
        this.side.addEventListener("change", (e) => {
            const t = e.target;
            if (t.dataset.field && t.dataset.field !== "name")
                this.renderSide();
        });
    }
    current() {
        return this.rooms.find((r) => r.id === this.selectedRoom);
    }
    onDown(e) {
        if (e.button !== 0)
            return;
        const target = e.target;
        const p = this.point(e);
        const handle = target.closest("[data-handle]");
        const dev = target.closest("[data-dev]");
        const room = target.closest("[data-room]");
        if (handle) {
            const r = this.current();
            if (!r)
                return;
            this.drag = { kind: "resize", id: r.id, handle: handle.dataset.handle, start: { ...r } };
        }
        else if (dev) {
            const d = this.devices.find((x) => x.id === Number(dev.dataset.dev));
            if (!d)
                return;
            const [x, y] = this.position(d);
            this.selectedDevice = d.id;
            this.selectedRoom = d.roomId;
            this.drag = { kind: "device", id: d.id, dx: p.x - x, dy: p.y - y, fromRoom: d.roomId, fromX: d.x, fromY: d.y };
        }
        else if (room) {
            const r = this.rooms.find((x) => x.id === Number(room.dataset.room));
            if (!r)
                return;
            this.selectedRoom = r.id;
            this.selectedDevice = null;
            const devs = this.devices.filter((d) => d.roomId === r.id && d.x !== null && d.y !== null).map((d) => ({ id: d.id, x: d.x, y: d.y }));
            this.drag = { kind: "move", id: r.id, dx: p.x - r.x, dy: p.y - r.y, start: { ...r }, devices: devs };
        }
        else {
            this.selectedRoom = null;
            this.selectedDevice = null;
            this.render();
            return;
        }
        this.svg.setPointerCapture(e.pointerId);
        this.svg.classList.add("dragging");
        this.svg.focus({ preventScroll: true });
        e.preventDefault();
        this.render();
    }
    onMove(e) {
        if (!this.drag)
            return;
        const p = this.point(e);
        const drag = this.drag;
        if (drag.kind === "move") {
            const r = this.rooms.find((x) => x.id === drag.id);
            if (!r)
                return;
            r.x = Math.min(MAX_X - r.w, Math.max(0, snap(p.x - drag.dx)));
            r.y = Math.min(MAX_Y - r.h, Math.max(0, snap(p.y - drag.dy)));
            const ox = r.x - drag.start.x;
            const oy = r.y - drag.start.y;
            drag.devices.forEach((s) => {
                const d = this.devices.find((x) => x.id === s.id);
                if (d) {
                    d.x = s.x + ox;
                    d.y = s.y + oy;
                }
            });
        }
        else if (drag.kind === "resize") {
            const r = this.rooms.find((x) => x.id === drag.id);
            if (!r)
                return;
            const s = drag.start;
            const prev = { ...r };
            let left = s.x;
            let top = s.y;
            let right = s.x + s.w;
            let bottom = s.y + s.h;
            const h = drag.handle;
            if (h.includes("w"))
                left = Math.max(0, Math.min(right - MIN, snap(p.x)));
            if (h.includes("e"))
                right = Math.min(MAX_X, Math.max(left + MIN, snap(p.x)));
            if (h.includes("n"))
                top = Math.max(0, Math.min(bottom - MIN, snap(p.y)));
            if (h.includes("s"))
                bottom = Math.min(MAX_Y, Math.max(top + MIN, snap(p.y)));
            r.x = left;
            r.y = top;
            r.w = right - left;
            r.h = bottom - top;
            this.afterRoomChange(r, prev);
        }
        else if (drag.kind === "device") {
            const d = this.devices.find((x) => x.id === drag.id);
            if (!d)
                return;
            d.x = Math.round(p.x - drag.dx);
            d.y = Math.round(p.y - drag.dy);
            const over = this.rooms.find((r) => inside(r, d.x, d.y));
            this.layer.querySelectorAll(".pe-room").forEach((g) => g.classList.toggle("drop", !!over && g.dataset.room === String(over.id) && over.id !== drag.fromRoom));
        }
        this.renderCanvas();
        if (drag.kind !== "device")
            this.renderStatus();
    }
    onUp(e) {
        if (!this.drag)
            return;
        const drag = this.drag;
        this.drag = null;
        this.svg.classList.remove("dragging");
        if (this.svg.hasPointerCapture(e.pointerId))
            this.svg.releasePointerCapture(e.pointerId);
        if (drag.kind === "device") {
            const d = this.devices.find((x) => x.id === drag.id);
            if (d && d.x !== null && d.y !== null) {
                const target = this.rooms.find((r) => inside(r, d.x, d.y));
                if (!target) {
                    d.roomId = drag.fromRoom;
                    d.x = drag.fromX;
                    d.y = drag.fromY;
                    toast("Устройство можно поставить только внутри комнаты", "warning");
                }
                else {
                    const moved = Math.abs(d.x - (drag.fromX ?? -999)) > 2 || Math.abs(d.y - (drag.fromY ?? -999)) > 2;
                    if (!moved && drag.fromX === null) {
                        d.x = null;
                        d.y = null;
                    }
                    else {
                        d.x = Math.min(target.x + target.w - 18, Math.max(target.x + 18, snap(d.x)));
                        d.y = Math.min(target.y + target.h - 18, Math.max(target.y + 18, snap(d.y)));
                    }
                    if (target.id !== d.roomId) {
                        d.roomId = target.id;
                        toast(`«${d.name}» переносится в «${target.name}»`, "info");
                    }
                    this.selectedRoom = target.id;
                }
            }
        }
        const v = this.view;
        if (this.rooms.some((r) => r.x + r.w > v.x + v.w - 20 || r.y + r.h > v.y + v.h - 20))
            this.fitView();
        this.render();
    }
    onKey(e) {
        const r = this.current();
        if (!r)
            return;
        const step = e.shiftKey ? 50 : SNAP;
        const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (moves[e.key]) {
            e.preventDefault();
            const [dx, dy] = moves[e.key];
            const nx = Math.min(MAX_X - r.w, Math.max(0, r.x + dx));
            const ny = Math.min(MAX_Y - r.h, Math.max(0, r.y + dy));
            this.devices.forEach((d) => {
                if (d.roomId === r.id && d.x !== null && d.y !== null) {
                    d.x += nx - r.x;
                    d.y += ny - r.y;
                }
            });
            r.x = nx;
            r.y = ny;
            this.render();
        }
        else if (e.key === "Delete") {
            e.preventDefault();
            this.deleteRoom();
        }
        else if (e.key === "Escape") {
            this.selectedRoom = null;
            this.selectedDevice = null;
            this.render();
        }
    }
    afterRoomChange(r, prev) {
        this.devices.forEach((d) => {
            if (d.roomId !== r.id || d.x === null || d.y === null)
                return;
            if (prev.w !== r.w || prev.h !== r.h || prev.x !== r.x || prev.y !== r.y) {
                d.x = Math.min(r.x + r.w - 18, Math.max(r.x + 18, d.x));
                d.y = Math.min(r.y + r.h - 18, Math.max(r.y + 18, d.y));
            }
        });
    }
    setIcon(name) {
        const r = this.current();
        if (!r)
            return;
        r.icon = name;
        this.render();
    }
    autoPlace() {
        if (this.selectedDevice !== null) {
            const d = this.devices.find((x) => x.id === this.selectedDevice);
            if (d) {
                d.x = null;
                d.y = null;
            }
        }
        else if (this.selectedRoom !== null) {
            this.devices.forEach((d) => {
                if (d.roomId === this.selectedRoom) {
                    d.x = null;
                    d.y = null;
                }
            });
        }
        this.render();
    }
    freeSpot(w, h) {
        const all = [...this.rooms, ...this.original.rooms];
        for (let y = 0; y <= MAX_Y - h; y += 10) {
            for (let x = 0; x <= MAX_X - w; x += 10) {
                const cand = { id: 0, slug: "", name: "", icon: "", x, y, w, h };
                if (!all.some((r) => overlaps(cand, r)))
                    return { x, y };
            }
        }
        return null;
    }
    async addRoom() {
        const taken = new Set(this.rooms.map((r) => r.name));
        let n = 1;
        while (taken.has(`Новая комната${n > 1 ? " " + n : ""}`))
            n += 1;
        const name = `Новая комната${n > 1 ? " " + n : ""}`;
        const spot = this.freeSpot(300, 250);
        if (!spot) {
            toast("На плане нет свободного места для новой комнаты", "warning");
            return;
        }
        try {
            const room = await api.adminCreateRoom({ name, icon: "room", plan_x: spot.x, plan_y: spot.y, plan_w: 300, plan_h: 250 });
            store.rooms = [...store.rooms, room];
            const draft = roomFrom(room);
            this.original.rooms.push({ ...draft });
            this.rooms.push(draft);
            this.selectedRoom = room.id;
            this.selectedDevice = null;
            this.fitView();
            this.render();
            toast(`Комната «${room.name}» добавлена — переименуйте её и разместите на плане`, "success");
            qs('[data-field="name"]', this.side)?.select();
        }
        catch (e) {
            toast(e instanceof ApiError ? e.message : "Не удалось добавить комнату", "error");
        }
    }
    async deleteRoom() {
        const r = this.current();
        if (!r)
            return;
        const inDraft = this.devices.filter((d) => d.roomId === r.id).length;
        const inSaved = this.original.devices.filter((d) => d.roomId === r.id).length;
        if (inDraft || inSaved) {
            toast(`В комнате «${r.name}» есть устройства — сначала перенесите их и сохраните план`, "warning");
            return;
        }
        if (this.rooms.length <= 1) {
            toast("Нельзя удалить последнюю комнату", "warning");
            return;
        }
        const ok = await confirmDialog("Удалить комнату?", `Комната «${r.name}» будет удалена с плана. Действие нельзя отменить.`, "Удалить", true);
        if (!ok)
            return;
        try {
            await api.adminDeleteRoom(r.id);
            store.rooms = store.rooms.filter((x) => x.id !== r.id);
            this.rooms = this.rooms.filter((x) => x.id !== r.id);
            this.original.rooms = this.original.rooms.filter((x) => x.id !== r.id);
            this.selectedRoom = null;
            this.render();
            toast(`Комната «${r.name}» удалена`, "success");
        }
        catch (e) {
            toast(e instanceof ApiError ? e.message : "Не удалось удалить комнату", "error");
        }
    }
    async save() {
        if (this.saving || !this.dirty || this.conflicts().size)
            return;
        const empty = this.rooms.find((r) => !r.name.trim());
        if (empty) {
            toast("У каждой комнаты должно быть название", "warning");
            return;
        }
        const before = new Map(this.original.devices.map((d) => [d.id, d]));
        const changed = this.devices.filter((d) => {
            const o = before.get(d.id);
            return !o || o.roomId !== d.roomId || o.x !== d.x || o.y !== d.y;
        });
        this.saving = true;
        this.renderStatus();
        try {
            const res = await api.adminSavePlan({
                rooms: this.rooms.map((r) => ({ id: r.id, name: r.name.trim(), icon: r.icon, plan_x: r.x, plan_y: r.y, plan_w: r.w, plan_h: r.h })),
                devices: changed.map((d) => ({ id: d.id, room_id: d.roomId, plan_x: d.x, plan_y: d.y })),
            });
            store.rooms = res.rooms;
            store.setDevices(res.devices);
            this.reset();
            toast(changed.length ? `План сохранён · перемещено устройств: ${changed.length}` : "План сохранён", "success");
        }
        catch (e) {
            toast(e instanceof ApiError ? e.message : "Не удалось сохранить план", "error");
        }
        finally {
            this.saving = false;
            this.render();
        }
    }
    render() {
        this.renderCanvas();
        this.renderSide();
        this.renderStatus();
    }
    renderCanvas() {
        const v = this.view;
        this.svg.setAttribute("viewBox", `${v.x} ${v.y} ${v.w} ${v.h}`);
        const bad = this.conflicts();
        const rooms = this.rooms
            .map((r) => {
            const sel = r.id === this.selectedRoom;
            const cls = `pe-room${sel ? " selected" : ""}${bad.has(r.id) ? " conflict" : ""}`;
            const label = `${metres(r.w)} × ${metres(r.h)} м`;
            return `<g class="${cls}" data-room="${r.id}">
          <rect class="pe-floor" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="6"/>
          <svg x="${r.x + 16}" y="${r.y + 16}" width="26" height="26" viewBox="0 0 24 24" class="pe-room-ico" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${iconInner(ROOM_ICON[r.icon] ?? "room")}</svg>
          <text class="pe-name" x="${r.x + 50}" y="${r.y + 35}">${esc(r.name || "Без названия")}</text>
          <text class="pe-size" x="${r.x + 16}" y="${r.y + 64}">${label}</text>
        </g>`;
        })
            .join("");
        const devices = this.devices
            .filter((d) => d.type !== "curtains")
            .map((d) => {
            const [x, y] = this.position(d);
            const auto = d.x === null || d.y === null;
            return `<g class="pe-dev${d.id === this.selectedDevice ? " selected" : ""}${auto ? " auto" : ""}" data-dev="${d.id}" transform="translate(${x} ${y})"><title>${esc(d.name)}</title><circle r="20"/><svg x="-11" y="-11" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${iconInner(TYPE_ICON[d.type] ?? "plug")}</svg></g>`;
        })
            .join("");
        const sel = this.current();
        let handles = "";
        if (sel) {
            const pts = {
                nw: [sel.x, sel.y],
                n: [sel.x + sel.w / 2, sel.y],
                ne: [sel.x + sel.w, sel.y],
                e: [sel.x + sel.w, sel.y + sel.h / 2],
                se: [sel.x + sel.w, sel.y + sel.h],
                s: [sel.x + sel.w / 2, sel.y + sel.h],
                sw: [sel.x, sel.y + sel.h],
                w: [sel.x, sel.y + sel.h / 2],
            };
            handles = HANDLES.map((h) => `<rect class="pe-handle h-${h}" data-handle="${h}" x="${pts[h][0] - 9}" y="${pts[h][1] - 9}" width="18" height="18" rx="5"/>`).join("");
            handles += `<text class="pe-coords" x="${sel.x}" y="${sel.y - 14}">x ${metres(sel.x)} · y ${metres(sel.y)} м</text>`;
        }
        this.layer.innerHTML = `${rooms}<g class="pe-devs">${devices}</g>${handles}`;
    }
    renderStatus() {
        const status = qs("[data-pe-status]", this.root);
        const bad = this.conflicts();
        const saveBtn = qs('[data-pe="save"]', this.root);
        const undoBtn = qs('[data-pe="undo"]', this.root);
        const dirty = this.dirty;
        saveBtn.disabled = !dirty || bad.size > 0 || this.saving;
        undoBtn.disabled = !dirty || this.saving;
        if (this.saving) {
            status.className = "pe-status";
            status.textContent = "Сохранение…";
        }
        else if (bad.size) {
            const names = this.rooms.filter((r) => bad.has(r.id)).map((r) => `«${r.name}»`);
            status.className = "pe-status bad";
            status.innerHTML = `${icon("alert")}Пересекаются: ${esc(names.join(", "))}`;
        }
        else if (dirty) {
            status.className = "pe-status warn";
            status.innerHTML = `${icon("edit")}Есть несохранённые изменения`;
        }
        else {
            status.className = "pe-status ok";
            status.innerHTML = `${icon("check")}План сохранён`;
        }
    }
    renderSide() {
        const r = this.current();
        const dev = this.devices.find((d) => d.id === this.selectedDevice);
        if (!r) {
            const area = this.rooms.reduce((s, x) => s + (x.w * x.h) / 10000, 0);
            this.side.innerHTML = `<h3>${icon("layout")}План дома</h3>
        <div class="pe-facts"><div><b>${this.rooms.length}</b><span>комнат</span></div><div><b>${area.toFixed(1).replace(".", ",")}</b><span>м²</span></div><div><b>${this.devices.length}</b><span>устройств</span></div></div>
        <p class="soft">Выберите комнату на плане, чтобы переименовать её, сменить значок или изменить размеры.</p>
        <ul class="pe-tips"><li>Стрелки двигают выбранную комнату на 10 см, Shift + стрелки — на 50 см</li><li>Комнаты не должны пересекаться — такие подсвечиваются красным</li><li>Полупрозрачные устройства расставлены автоматически, перетащите их, чтобы закрепить место</li></ul>`;
            return;
        }
        const devs = this.devices.filter((d) => d.roomId === r.id);
        const savedDevs = this.original.devices.filter((d) => d.roomId === r.id).length;
        const canDelete = !devs.length && !savedDevs && this.rooms.length > 1;
        const field = (key, label, min) => `<div class="field"><label>${label}</label><input class="input" type="number" step="0.1" min="${min}" data-field="${key}" value="${(r[key] / 100).toFixed(1)}"></div>`;
        this.side.innerHTML = `<h3>${icon(ROOM_ICON[r.icon] ?? "room")}Комната</h3>
      <div class="field"><label for="pe-name">Название</label><input class="input" id="pe-name" data-field="name" maxlength="80" value="${esc(r.name)}"></div>
      <div class="field"><label>Значок</label><div class="pe-icons">${ICONS.map(([name, title]) => `<button class="pe-icon${r.icon === name ? " active" : ""}" data-pe="icon" data-icon="${name}" title="${title}" aria-label="${title}">${icon(ROOM_ICON[name])}</button>`).join("")}</div></div>
      <div class="pe-grid4">${field("x", "X, м", 0)}${field("y", "Y, м", 0)}${field("w", "Ширина, м", 1)}${field("h", "Длина, м", 1)}</div>
      <div class="field"><label>Устройства (${devs.length})</label><div class="pe-devlist">${devs.length
            ? devs.map((d) => `<button class="pe-devchip${d.id === this.selectedDevice ? " active" : ""}" data-pe="pick-device" data-id="${d.id}">${icon(TYPE_ICON[d.type] ?? "plug")}<span>${esc(d.name)}</span>${d.x === null ? '<small>авто</small>' : ""}</button>`).join("")
            : '<span class="muted">Пусто — перетащите сюда устройство с плана</span>'}</div></div>
      ${dev && dev.roomId === r.id ? `<div class="pe-selected-dev">${icon(TYPE_ICON[dev.type] ?? "plug")}<b>${esc(dev.name)}</b></div>` : ""}
      <div class="pe-actions">
        <button class="btn btn-ghost btn-sm" data-pe="auto" ${devs.length ? "" : "disabled"}>${icon("refresh")}${dev && dev.roomId === r.id ? "Авторасстановка устройства" : "Расставить автоматически"}</button>
        <button class="btn btn-danger btn-sm" data-pe="delete" ${canDelete ? "" : "disabled"} title="${canDelete ? "Удалить комнату" : "Удалить можно только пустую комнату"}">${icon("trash")}Удалить</button>
      </div>`;
    }
}
