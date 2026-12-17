import { createDeviceCard, updateDeviceCard } from "../components/deviceCard.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import { esc, qs, qsa } from "../utils.js";
const CATEGORIES = [
    { key: "all", label: "Все приборы", icon: "grid", types: [] },
    { key: "security", label: "Безопасность", icon: "shield", types: ["lock", "alarm", "water"] },
    { key: "home", label: "Кухня и быт", icon: "kettle", types: ["kettle", "washer"] },
    { key: "cleaning", label: "Уборка и воздух", icon: "vacuum", types: ["vacuum", "purifier"] },
    { key: "media", label: "Медиа", icon: "tv", types: ["tv", "speaker"] },
    { key: "curtains", label: "Шторы", icon: "curtains", types: ["curtains"] },
    { key: "energy", label: "Розетки", icon: "plug", types: ["socket"] },
];
export function renderDevices(root, params) {
    let category = "all";
    let room = params.get("room") || "";
    root.innerHTML = `
    <div class="card" style="padding:14px 16px">
      <div class="stack" style="gap:10px">
        <div class="filters" data-cat>${CATEGORIES.map((c) => `<button class="chip${c.key === "all" ? " active" : ""}" data-key="${c.key}">${icon(c.icon)}${esc(c.label)}</button>`).join("")}</div>
        <div class="filters" data-room><button class="chip" data-key="">Все комнаты</button>${store.rooms.map((r) => `<button class="chip" data-key="${r.slug}">${esc(r.name)}</button>`).join("")}</div>
      </div>
    </div>
    <div class="dev-grid" data-grid></div>
    <div class="empty" data-empty hidden>${icon("grid")}<p>В этой категории устройств нет</p></div>`;
    const grid = qs("[data-grid]", root);
    const cards = new Map();
    const visible = (d) => {
        if (room && d.room !== room)
            return false;
        const cat = CATEGORIES.find((c) => c.key === category);
        if (cat.types.length)
            return cat.types.includes(d.type);
        if (!room)
            return d.type !== "light" && d.type !== "thermostat";
        return true;
    };
    const render = () => {
        qsa("[data-cat] .chip", root).forEach((c) => c.classList.toggle("active", c.dataset.key === category));
        qsa("[data-room] .chip", root).forEach((c) => c.classList.toggle("active", c.dataset.key === room));
        grid.innerHTML = "";
        cards.clear();
        const list = store.list(visible);
        list.forEach((d) => {
            const card = createDeviceCard(d);
            cards.set(d.id, card);
            grid.appendChild(card);
        });
        qs("[data-empty]", root).hidden = list.length > 0;
    };
    root.addEventListener("click", (e) => {
        const chip = e.target.closest(".chip[data-key]");
        if (!chip)
            return;
        if (chip.closest("[data-cat]"))
            category = chip.dataset.key || "all";
        if (chip.closest("[data-room]"))
            room = chip.dataset.key || "";
        render();
    });
    render();
    store.onDevices((changed) => {
        let rerender = false;
        changed.forEach((d) => {
            const card = cards.get(d.id);
            if (card)
                updateDeviceCard(card, d);
            else if (visible(d))
                rerender = true;
        });
        if (rerender || Array.from(cards.keys()).some((id) => !store.devices.has(id)))
            render();
    });
}
