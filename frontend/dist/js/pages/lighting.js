import { createDeviceCard, updateDeviceCard } from "../components/deviceCard.js";
import { icon, ROOM_ICON } from "../icons.js";
import { store } from "../store.js";
import { switchHtml } from "../ui.js";
import { esc, qs, qsa } from "../utils.js";
export function renderLighting(root) {
    const rooms = store.rooms.filter((r) => store.list((d) => d.type === "light" && d.room === r.slug).length);
    root.innerHTML = `
    <div class="toolbar">
      <div class="filters" data-filter><button class="chip active" data-room="">Все комнаты</button>${rooms.map((r) => `<button class="chip" data-room="${r.slug}">${esc(r.name)}</button>`).join("")}</div>
      <div class="row"><button class="btn btn-ghost" data-all="off">${icon("power")}Выключить всё</button><button class="btn btn-primary" data-all="on">${icon("bulb")}Включить всё</button></div>
    </div>
    <div class="stack" data-groups style="gap:28px">${rooms
        .map((r) => `<section class="room-group" data-group="${r.slug}">
          <div class="room-group-head"><h2>${icon(ROOM_ICON[r.icon] || "room")}${esc(r.name)} <span class="badge" data-count></span></h2>${switchHtml(false, `data-room-switch="${r.slug}"`, `Свет: ${r.name}`)}</div>
          <div class="dev-grid"></div>
        </section>`)
        .join("")}</div>`;
    const cards = new Map();
    for (const r of rooms) {
        const grid = qs(`[data-group="${r.slug}"] .dev-grid`, root);
        store.list((d) => d.type === "light" && d.room === r.slug).forEach((d) => {
            const card = createDeviceCard(d);
            cards.set(d.id, card);
            grid.appendChild(card);
        });
    }
    const updateHeads = () => {
        for (const r of rooms) {
            const ls = store.list((d) => d.type === "light" && d.room === r.slug);
            const on = ls.filter((d) => d.state.on).length;
            const group = qs(`[data-group="${r.slug}"]`, root);
            if (!group)
                continue;
            const badge = qs("[data-count]", group);
            badge.textContent = `горит ${on} из ${ls.length}`;
            badge.className = `badge ${on ? "warn" : ""}`;
            const sw = qs("[data-room-switch]", group);
            if (sw)
                sw.checked = on > 0;
        }
    };
    updateHeads();
    root.addEventListener("change", (e) => {
        const t = e.target;
        if (t.dataset.roomSwitch)
            store.bulk({ type: "light", room: t.dataset.roomSwitch }, { on: t.checked });
    });
    root.addEventListener("click", (e) => {
        const t = e.target;
        const all = t.closest("[data-all]");
        if (all) {
            const on = all.dataset.all === "on";
            store.bulk({ type: "light", room: "*" }, { on }, on ? "Весь свет включён" : "Весь свет выключен");
        }
        const chip = t.closest("[data-room]");
        if (chip && chip.parentElement?.hasAttribute("data-filter")) {
            qsa("[data-filter] .chip", root).forEach((c) => c.classList.toggle("active", c === chip));
            qsa("[data-group]", root).forEach((g) => (g.hidden = !!chip.dataset.room && g.dataset.group !== chip.dataset.room));
        }
    });
    store.onDevices((changed) => {
        changed.forEach((d) => {
            const card = cards.get(d.id);
            if (card)
                updateDeviceCard(card, d);
        });
        updateHeads();
    });
}
