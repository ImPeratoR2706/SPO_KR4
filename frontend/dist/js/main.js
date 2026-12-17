import { api, getToken, onUnauthorized, setToken } from "./api.js";
import { destroyShell, onLogout } from "./layout.js";
import { navigate } from "./router.js";
import { store } from "./store.js";
import { toast } from "./ui.js";
async function startSession(session) {
    setToken(session.token);
    store.user = session.user;
    await store.loadBase();
    store.startPolling();
    destroyShell();
    if (location.hash && location.hash !== "#/" && location.hash !== "#") {
        await navigate();
    }
    else {
        location.hash = "/";
        await navigate();
    }
    toast(`Добро пожаловать, ${session.user.full_name.split(" ")[0]}!`, "success");
}
function logout(expired = false) {
    setToken(null);
    store.reset();
    destroyShell();
    toast(expired ? "Сессия истекла — войдите снова" : "Вы вышли из системы", expired ? "warning" : "info");
    if (location.hash !== "#/")
        location.hash = "/";
    else
        navigate();
}
async function boot() {
    onUnauthorized(() => logout(true));
    onLogout(() => logout());
    window.addEventListener("domovoy:login", (e) => {
        startSession(e.detail).catch(() => toast("Не удалось загрузить данные дома", "error"));
    });
    if (getToken()) {
        try {
            store.user = await api.me();
            await store.loadBase();
            store.startPolling();
        }
        catch {
            setToken(null);
            store.reset();
        }
    }
    window.addEventListener("hashchange", () => {
        navigate();
    });
    await navigate();
}
boot();
