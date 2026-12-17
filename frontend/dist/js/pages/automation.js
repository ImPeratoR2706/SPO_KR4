import { api, ApiError } from "../api.js";
import { icon, SCENE_ICON } from "../icons.js";
import { store } from "../store.js";
import { confirmDialog, switchHtml, toast } from "../ui.js";
import { esc, nowHour, qs, ripple, timeToHour } from "../utils.js";
const ACTIONS = {
    light: [
        { label: "Включить", state: { on: true } },
        { label: "Включить на 30%", state: { on: true, brightness: 30 } },
        { label: "Включить на 100%", state: { on: true, brightness: 100 } },
        { label: "Выключить", state: { on: false } },
    ],
    curtains: [
        { label: "Открыть", state: { position: 100 } },
        { label: "Открыть наполовину", state: { position: 50 } },
        { label: "Закрыть", state: { position: 0 } },
    ],
    thermostat: [
        { label: "Установить 18°", state: { target: 18 } },
        { label: "Установить 20°", state: { target: 20 } },
        { label: "Установить 22°", state: { target: 22 } },
        { label: "Установить 24°", state: { target: 24 } },
        { label: "Режим «Авто»", state: { mode: "auto" } },
        { label: "Выключить", state: { mode: "off" } },
    ],
    vacuum: [
        { label: "Начать уборку", state: { status: "cleaning" } },
        { label: "Вернуть на базу", state: { status: "docked" } },
    ],
    lock: [
        { label: "Запереть дверь", state: { locked: true } },
        { label: "Открыть дверь", state: { locked: false } },
    ],
    alarm: [
        { label: "Режим «Нет дома»", state: { mode: "away" } },
        { label: "Режим «Я дома»", state: { mode: "home" } },
        { label: "Снять охрану", state: { mode: "off" } },
    ],
    kettle: [
        { label: "Вскипятить", state: { on: true, target: 100 } },
        { label: "Нагреть до 80°", state: { on: true, target: 80 } },
    ],
    washer: [{ label: "Запустить стирку", state: { status: "running" } }],
    purifier: [
        { label: "Включить (авто)", state: { on: true, mode: "auto" } },
        { label: "Ночной режим", state: { on: true, mode: "night" } },
        { label: "Выключить", state: { on: false } },
    ],
    tv: [
        { label: "Включить", state: { on: true } },
        { label: "Выключить", state: { on: false } },
    ],
    speaker: [
        { label: "Включить музыку", state: { playing: true } },
        { label: "Пауза", state: { playing: false } },
    ],
    socket: [
        { label: "Включить", state: { on: true } },
        { label: "Выключить", state: { on: false } },
    ],
    water: [
        { label: "Перекрыть воду", state: { valve_open: false } },
        { label: "Открыть воду", state: { valve_open: true } },
    ],
};
function targetOptions() {
    const out = [
        { label: "Весь свет в доме", target: { type: "light", room: "*" }, type: "light", group: "Группы" },
        { label: "Все шторы", target: { type: "curtains", room: "*" }, type: "curtains", group: "Группы" },
        { label: "Климат во всех комнатах", target: { type: "thermostat", room: "*" }, type: "thermostat", group: "Группы" },
    ];
    for (const r of store.rooms) {
        if (store.list((d) => d.room === r.slug && d.type === "light").length > 1) {
            out.push({ label: `Весь свет: ${r.name}`, target: { type: "light", room: r.slug }, type: "light", group: "Группы" });
        }
    }
    for (const d of store.list()) {
        out.push({ label: `${d.name} (${d.room_name})`, target: { type: d.type, room: d.room, name: d.name }, type: d.type, group: "Отдельные устройства" });
    }
    return out;
}
export function describeTarget(t) {
    const typeLabel = store.meta?.types?.[t.type || ""] || t.type || "Устройство";
    if (t.name)
        return `${t.name}${t.room && t.room !== "*" ? ` · ${store.roomName(t.room)}` : ""}`;
    if (!t.room || t.room === "*")
        return `${typeLabel}: весь дом`;
    return `${typeLabel}: ${store.roomName(t.room)}`;
}
export function describeState(type, s) {
    const defs = type ? ACTIONS[type] : undefined;
    const exact = defs?.find((a) => JSON.stringify(a.state) === JSON.stringify(s));
    if (exact)
        return exact.label.toLowerCase();
    const parts = [];
    if ("on" in s)
        parts.push(s.on ? "включить" : "выключить");
    if ("brightness" in s)
        parts.push(`яркость ${s.brightness}%`);
    if ("position" in s)
        parts.push(s.position === 0 ? "закрыть" : s.position === 100 ? "открыть" : `открыть на ${s.position}%`);
    if ("target" in s)
        parts.push(type === "kettle" ? `нагреть до ${s.target}°` : `${s.target}°`);
    if ("mode" in s)
        parts.push(`режим «${store.meta?.thermostat_modes[s.mode] || store.meta?.alarm_modes[s.mode] || store.meta?.purifier_modes[s.mode] || s.mode}»`);
    if ("status" in s)
        parts.push(s.status === "cleaning" ? "начать уборку" : s.status === "running" ? "запустить" : s.status);
    if ("locked" in s)
        parts.push(s.locked ? "запереть" : "открыть");
    if ("playing" in s)
        parts.push(s.playing ? "играть" : "пауза");
    if ("valve_open" in s)
        parts.push(s.valve_open ? "открыть воду" : "перекрыть воду");
    return parts.join(", ");
}
export async function renderAutomation(root) {
    const options = targetOptions();
    const groups = Array.from(new Set(options.map((o) => o.group)));
    root.innerHTML = `
    <section class="card">
      <div class="card-head"><h2>${icon("sparkles")}Сценарии</h2><span class="muted">Нажмите, чтобы мгновенно перестроить весь дом</span></div>
      <div class="scenes" data-scenes><div class="skeleton"></div></div>
    </section>
    <section class="card">
      <div class="card-head"><h2>${icon("calendar")}Расписание на сутки</h2><span class="badge accent" data-count></span></div>
      <div class="day-ruler"><div class="dr-rail"></div><div data-markers></div><div class="dr-now" data-now></div><div class="dr-labels"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div></div>
    </section>
    <section class="two-col">
      <div class="card">
        <div class="card-head"><h2>${icon("clock")}Расписания</h2><span class="muted">Выполняются автоматически каждый день</span></div>
        <div class="auto-list" data-list></div>
      </div>
      <form class="card stack" data-form>
        <div class="card-head" style="margin:0"><h2>${icon("plus")}Новое расписание</h2></div>
        <div class="form-grid">
          <div class="field full"><label for="a-name">Название</label><input class="input" id="a-name" name="name" required maxlength="120" placeholder="Например: Подогреть кухню к завтраку"></div>
          <div class="field"><label for="a-time">Время</label><input class="input" id="a-time" name="time" type="time" required value="07:00"></div>
          <div class="field"><label for="a-target">Что</label><select class="select" id="a-target" name="target">${groups
        .map((g) => `<optgroup label="${esc(g)}">${options.map((o, i) => (o.group === g ? `<option value="${i}">${esc(o.label)}</option>` : "")).join("")}</optgroup>`)
        .join("")}</select></div>
          <div class="field full"><label for="a-action">Действие</label><select class="select" id="a-action" name="action"></select></div>
        </div>
        <div class="form-error" data-error></div>
        <button class="btn btn-primary" type="submit">${icon("check")}Добавить расписание</button>
        <p class="muted">Новое расписание сразу появится на шкале суток и в «Машине времени» на главной странице.</p>
      </form>
    </section>`;
    const scenesBox = qs("[data-scenes]", root);
    const list = qs("[data-list]", root);
    const form = qs("[data-form]", root);
    const targetSel = qs("#a-target", root);
    const actionSel = qs("#a-action", root);
    let autos = [];
    const fillActions = () => {
        const opt = options[Number(targetSel.value)];
        actionSel.innerHTML = (ACTIONS[opt.type] || []).map((a, i) => `<option value="${i}">${esc(a.label)}</option>`).join("");
    };
    targetSel.addEventListener("change", fillActions);
    fillActions();
    const renderList = (highlight) => {
        qs("[data-count]", root).textContent = `${autos.filter((a) => a.enabled).length} активных из ${autos.length}`;
        qs("[data-markers]", root).innerHTML = autos
            .map((a) => `<div class="dr-marker${a.enabled ? "" : " off"}" data-jump="${a.id}" style="left:${(timeToHour(a.run_at) / 24) * 100}%" title="${esc(a.run_at)} — ${esc(a.name)}"></div>`)
            .join("");
        qs("[data-now]", root).style.left = `${(nowHour() / 24) * 100}%`;
        list.innerHTML = autos.length
            ? autos
                .map((a) => `<div class="auto-row${a.enabled ? "" : " disabled"}${a.id === highlight ? " highlight" : ""}" data-id="${a.id}">
            <div class="auto-time">${esc(a.run_at)}</div>
            <div class="grow"><div class="auto-name">${esc(a.name)}</div><div class="auto-desc">${esc(describeTarget(a.target))} → ${esc(describeState(a.target.type, a.state))}</div></div>
            <div class="auto-actions">${switchHtml(a.enabled, 'data-toggle', "Включить расписание")}<button class="icon-btn" type="button" data-run title="Выполнить сейчас">${icon("play")}</button><button class="icon-btn del" type="button" data-del title="Удалить">${icon("trash")}</button></div>
          </div>`)
                .join("")
            : `<div class="empty">${icon("clock")}<p>Расписаний пока нет — добавьте первое</p></div>`;
    };
    const load = async (highlight) => {
        autos = await api.automations();
        renderList(highlight);
    };
    root.addEventListener("click", async (e) => {
        const t = e.target;
        const marker = t.closest("[data-jump]");
        if (marker) {
            const row = qs(`.auto-row[data-id="${marker.dataset.jump}"]`, list);
            row?.scrollIntoView({ behavior: "smooth", block: "center" });
            row?.classList.remove("highlight");
            void row?.offsetWidth;
            row?.classList.add("highlight");
            return;
        }
        const sceneBtn = t.closest("[data-scene]");
        if (sceneBtn) {
            ripple(sceneBtn, e);
            sceneBtn.classList.remove("running");
            void sceneBtn.offsetWidth;
            sceneBtn.classList.add("running");
            try {
                const res = await api.runScene(Number(sceneBtn.dataset.scene));
                store.upsert(res.devices);
                toast(`Сценарий «${res.scene}» запущен — изменено устройств: ${res.changed}`, "success");
            }
            catch (err) {
                toast(err instanceof ApiError ? err.message : "Ошибка запуска", "error");
            }
            return;
        }
        const row = t.closest(".auto-row");
        if (!row)
            return;
        const id = Number(row.dataset.id);
        const auto = autos.find((a) => a.id === id);
        if (!auto)
            return;
        if (t.closest("[data-run]")) {
            try {
                const res = await api.runAutomation(id);
                store.upsert(res.devices);
                toast(`«${auto.name}» выполнено — изменено устройств: ${res.changed}`, "success");
            }
            catch (err) {
                toast(err instanceof ApiError ? err.message : "Ошибка", "error");
            }
        }
        if (t.closest("[data-del]")) {
            if (!(await confirmDialog("Удалить расписание?", `«${auto.name}» в ${auto.run_at} больше не будет выполняться.`, "Удалить", true)))
                return;
            try {
                await api.deleteAutomation(id);
                toast("Расписание удалено", "success");
                await load();
            }
            catch (err) {
                toast(err instanceof ApiError ? err.message : "Ошибка", "error");
            }
        }
    });
    root.addEventListener("change", async (e) => {
        const t = e.target;
        if (!t.hasAttribute("data-toggle"))
            return;
        const row = t.closest(".auto-row");
        if (!row)
            return;
        try {
            const updated = await api.toggleAutomation(Number(row.dataset.id), t.checked);
            autos = autos.map((a) => (a.id === updated.id ? updated : a));
            renderList();
            toast(`Расписание «${updated.name}» ${updated.enabled ? "включено" : "отключено"}`, "info");
        }
        catch (err) {
            t.checked = !t.checked;
            toast(err instanceof ApiError ? err.message : "Ошибка", "error");
        }
    });
    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const err = qs("[data-error]", form);
        err.textContent = "";
        const opt = options[Number(targetSel.value)];
        const action = ACTIONS[opt.type][Number(actionSel.value)];
        const fd = new FormData(form);
        try {
            const created = await api.createAutomation({ name: String(fd.get("name")).trim(), time: String(fd.get("time")), target: opt.target, state: action.state });
            toast(`Расписание «${created.name}» добавлено на ${created.run_at}`, "success");
            form.reset();
            (qs("#a-time", form)).value = "07:00";
            fillActions();
            await load(created.id);
        }
        catch (ex) {
            err.textContent = ex instanceof ApiError ? ex.message : "Не удалось сохранить расписание";
        }
    });
    const renderScenes = (scenes) => {
        scenesBox.innerHTML = scenes
            .map((s) => `<button class="scene" data-scene="${s.id}" style="--c:${esc(s.color)}"><span class="scene-ico">${icon(SCENE_ICON[s.icon] || "sparkles")}</span><span class="scene-name">${esc(s.name)}</span><span class="scene-desc">${esc(s.description)}</span></button>`)
            .join("");
    };
    api.scenes().then(renderScenes).catch(() => (scenesBox.innerHTML = ""));
    await load();
}
