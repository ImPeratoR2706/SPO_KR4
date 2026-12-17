import { api, ApiError } from "../api.js";
import { PlanEditor } from "../components/planEditor.js";
import { icon, TYPE_ICON } from "../icons.js";
import { store } from "../store.js";
import { confirmDialog, switchHtml, toast } from "../ui.js";
import { esc, qs, qsa } from "../utils.js";
function initials(name) {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
}
function fail(e) {
    toast(e instanceof ApiError ? e.message : "Не удалось выполнить действие", "error");
}
export async function renderAdmin(root, params) {
    root.innerHTML = `<div class="card">
    <div class="tabs">
      <button class="tab active" data-tab="users">${icon("users")}Пользователи</button>
      <button class="tab" data-tab="devices">${icon("grid")}Устройства</button>
      <button class="tab" data-tab="plan">${icon("layout")}План дома и комнаты</button>
    </div>
    <div data-pane="users"></div>
    <div data-pane="devices" hidden></div>
    <div data-pane="plan" hidden></div>
  </div>`;
    qsa("[data-tab]", root).forEach((tab) => tab.addEventListener("click", () => {
        qsa("[data-tab]", root).forEach((t) => t.classList.toggle("active", t === tab));
        qsa("[data-pane]", root).forEach((p) => (p.hidden = p.dataset.pane !== tab.dataset.tab));
    }));
    await Promise.all([usersPane(qs('[data-pane="users"]', root)), devicesPane(qs('[data-pane="devices"]', root))]);
    new PlanEditor(qs('[data-pane="plan"]', root));
    const wanted = params?.get("tab");
    if (wanted)
        qs(`[data-tab="${wanted}"]`, root)?.click();
}
async function usersPane(pane) {
    let users = [];
    const render = () => {
        pane.innerHTML = `<div class="stack">
      <div class="table-wrap"><table class="data"><thead><tr><th>Пользователь</th><th>Роль</th><th>Активен</th><th>Создан</th><th></th></tr></thead><tbody>
      ${users
            .map((u) => `<tr data-uid="${u.id}">
          <td><div class="cell-user"><div class="avatar">${esc(initials(u.full_name))}</div><div><div style="font-weight:700">${esc(u.full_name)}${u.id === store.user?.id ? ' <span class="badge accent">вы</span>' : ""}</div><div class="muted">${esc(u.email)}</div></div></div></td>
          <td><select class="select" data-f="role" style="width:auto"><option value="resident"${u.role === "resident" ? " selected" : ""}>Жилец</option><option value="admin"${u.role === "admin" ? " selected" : ""}>Администратор</option></select></td>
          <td>${switchHtml(u.is_active, 'data-f="active"', "Активен")}</td>
          <td class="muted">${new Date(u.created_at).toLocaleDateString("ru-RU")}</td>
          <td><button class="icon-btn" data-f="delete" title="Удалить" ${u.id === store.user?.id ? "disabled" : ""}>${icon("trash")}</button></td>
        </tr>`)
            .join("")}
      </tbody></table></div>
      <form class="card form-grid" data-new style="box-shadow:none">
        <div class="field full"><h3>${icon("plus")} Добавить пользователя</h3></div>
        <div class="field"><label>Имя и фамилия</label><input class="input" name="full_name" required minlength="2"></div>
        <div class="field"><label>Email</label><input class="input" name="email" type="email" required></div>
        <div class="field"><label>Пароль</label><input class="input" name="password" type="password" minlength="6" required></div>
        <div class="field"><label>Роль</label><select class="select" name="role"><option value="resident">Жилец</option><option value="admin">Администратор</option></select></div>
        <div class="field full"><button class="btn btn-primary" type="submit">${icon("check")}Создать</button></div>
      </form>
    </div>`;
    };
    const load = async () => {
        users = await api.adminUsers();
        render();
    };
    pane.addEventListener("change", async (e) => {
        const t = e.target;
        const row = t.closest("[data-uid]");
        if (!row)
            return;
        const id = Number(row.dataset.uid);
        try {
            if (t.dataset.f === "role")
                await api.adminUpdateUser(id, { role: t.value });
            if (t.dataset.f === "active")
                await api.adminUpdateUser(id, { is_active: t.checked });
            toast("Пользователь обновлён", "success");
        }
        catch (err) {
            fail(err);
        }
        await load();
    });
    pane.addEventListener("click", async (e) => {
        const btn = e.target.closest('[data-f="delete"]');
        const row = btn?.closest("[data-uid]");
        if (!btn || !row)
            return;
        const user = users.find((u) => u.id === Number(row.dataset.uid));
        if (!user || !(await confirmDialog("Удалить пользователя?", `${user.full_name} потеряет доступ к дому. Это действие нельзя отменить.`, "Удалить", true)))
            return;
        try {
            await api.adminDeleteUser(user.id);
            toast("Пользователь удалён", "success");
            await load();
        }
        catch (err) {
            fail(err);
        }
    });
    pane.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        const fd = new FormData(form);
        try {
            await api.adminCreateUser({
                full_name: String(fd.get("full_name")),
                email: String(fd.get("email")),
                password: String(fd.get("password")),
                role: String(fd.get("role")),
            });
            toast("Пользователь создан", "success");
            await load();
        }
        catch (err) {
            fail(err);
        }
    });
    await load();
}
async function devicesPane(pane) {
    const types = store.meta?.types ?? {};
    const roomOptions = (selected) => store.rooms.map((r) => `<option value="${r.id}"${r.id === selected ? " selected" : ""}>${esc(r.name)}</option>`).join("");
    const render = () => {
        const devices = store.list();
        pane.innerHTML = `<div class="stack">
      <div class="table-wrap"><table class="data"><thead><tr><th>Устройство</th><th>Тип</th><th>Комната</th><th>Мощность, Вт</th><th>В сети</th><th></th></tr></thead><tbody>
      ${devices
            .map((d) => `<tr data-did="${d.id}">
          <td><div class="cell-user"><div class="dev-ico" style="width:34px;height:34px;border-radius:11px">${icon(TYPE_ICON[d.type])}</div><input class="input" data-f="name" value="${esc(d.name)}" maxlength="80" style="min-width:170px"></div></td>
          <td class="muted">${esc(types[d.type] || d.type)}</td>
          <td><select class="select" data-f="room" style="width:auto">${roomOptions(d.room_id)}</select></td>
          <td><input class="input" data-f="power" type="number" min="0" max="10000" value="${d.power_w}" style="width:100px"></td>
          <td>${switchHtml(d.is_online, 'data-f="online"', "В сети")}</td>
          <td><button class="icon-btn" data-f="delete" title="Удалить">${icon("trash")}</button></td>
        </tr>`)
            .join("")}
      </tbody></table></div>
      <form class="card form-grid" data-new style="box-shadow:none">
        <div class="field full"><h3>${icon("plus")} Добавить устройство</h3></div>
        <div class="field"><label>Название</label><input class="input" name="name" required maxlength="80" placeholder="Например: Торшер"></div>
        <div class="field"><label>Тип</label><select class="select" name="type">${Object.entries(types).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("")}</select></div>
        <div class="field"><label>Комната</label><select class="select" name="room_id">${roomOptions(store.rooms[0]?.id ?? 0)}</select></div>
        <div class="field"><label>Мощность, Вт</label><input class="input" name="power_w" type="number" min="0" max="10000" value="10"></div>
        <label class="checkline field full" style="flex-direction:row;align-items:center;gap:10px">${switchHtml(false, 'name="rgb"', "RGB")}<span class="soft">RGB-подсветка (только для освещения)</span></label>
        <div class="field full"><button class="btn btn-primary" type="submit">${icon("check")}Добавить</button></div>
      </form>
    </div>`;
    };
    const save = async (id, data) => {
        try {
            const d = await api.adminUpdateDevice(id, data);
            store.upsert([d]);
            toast(`«${d.name}» обновлено`, "success");
        }
        catch (err) {
            fail(err);
            render();
        }
    };
    pane.addEventListener("change", (e) => {
        const t = e.target;
        const row = t.closest("[data-did]");
        if (!row)
            return;
        const id = Number(row.dataset.did);
        if (t.dataset.f === "name" && t.value.trim())
            save(id, { name: t.value.trim() });
        if (t.dataset.f === "room")
            save(id, { room_id: Number(t.value) });
        if (t.dataset.f === "power")
            save(id, { power_w: Number(t.value) });
        if (t.dataset.f === "online")
            save(id, { is_online: t.checked });
    });
    pane.addEventListener("click", async (e) => {
        const btn = e.target.closest('[data-f="delete"]');
        const row = btn?.closest("[data-did]");
        if (!btn || !row)
            return;
        const d = store.devices.get(Number(row.dataset.did));
        if (!d || !(await confirmDialog("Удалить устройство?", `«${d.name}» (${d.room_name}) будет удалено из системы.`, "Удалить", true)))
            return;
        try {
            await api.adminDeleteDevice(d.id);
            store.devices.delete(d.id);
            toast("Устройство удалено", "success");
            render();
        }
        catch (err) {
            fail(err);
        }
    });
    pane.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        const fd = new FormData(form);
        try {
            const d = await api.adminCreateDevice({
                name: String(fd.get("name")).trim(),
                type: String(fd.get("type")),
                room_id: Number(fd.get("room_id")),
                power_w: Number(fd.get("power_w")) || 0,
                rgb: fd.get("rgb") === "on",
            });
            store.upsert([d]);
            toast(`Устройство «${d.name}» добавлено`, "success");
            render();
        }
        catch (err) {
            fail(err);
        }
    });
    render();
}
