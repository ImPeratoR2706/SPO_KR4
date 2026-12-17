import { ensureShell, setActive } from "./layout.js";
import { renderAdmin } from "./pages/admin.js";
import { renderAutomation } from "./pages/automation.js";
import { renderClimate } from "./pages/climate.js";
import { renderDashboard } from "./pages/dashboard.js";
import { renderDevices } from "./pages/devices.js";
import { renderEnergy } from "./pages/energy.js";
import { renderEvents } from "./pages/events.js";
import { renderLighting } from "./pages/lighting.js";
import { renderLogin } from "./pages/login.js";
import { store } from "./store.js";

export type Cleanup = () => void;
type PageRender = (root: HTMLElement, params: URLSearchParams) => Cleanup | void | Promise<Cleanup | void>;

interface RouteDef {
  title: string;
  sub: string;
  render: PageRender;
  admin?: boolean;
}

const ROUTES: Record<string, RouteDef> = {
  "/": { title: "Главная", sub: "Ваш дом в реальном времени", render: renderDashboard },
  "/lighting": { title: "Освещение", sub: "Яркость, цветовая температура и подсветка", render: renderLighting },
  "/climate": { title: "Климат", sub: "Температура, влажность и качество воздуха", render: renderClimate },
  "/energy": { title: "Энергия", sub: "Потребление, расходы и советы по экономии", render: renderEnergy },
  "/devices": { title: "Устройства", sub: "Умные приборы, безопасность и бытовая техника", render: renderDevices },
  "/automation": { title: "Сценарии и расписания", sub: "Одно касание — и дом перестраивается", render: renderAutomation },
  "/events": { title: "Журнал событий", sub: "Всё, что происходило в доме", render: renderEvents },
  "/admin": { title: "Администрирование", sub: "Пользователи, устройства, комнаты и план дома", render: renderAdmin, admin: true },
};

let cleanup: Cleanup | null = null;
let token = 0;

function parse(): { path: string; params: URLSearchParams } {
  const hash = location.hash.replace(/^#/, "") || "/";
  const [path, q] = hash.split("?");
  return { path: path || "/", params: new URLSearchParams(q || "") };
}

export async function navigate(): Promise<void> {
  const current = ++token;
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  store.clearListeners();
  const { path, params } = parse();
  if (!store.user) {
    renderLogin();
    return;
  }
  const route = ROUTES[path];
  if (!route || (route.admin && !store.isAdmin)) {
    location.hash = "/";
    return;
  }
  const content = ensureShell();
  setActive(path, route.title, route.sub);
  const page = document.createElement("div");
  page.className = "page page-enter";
  content.replaceChildren(page);
  window.scrollTo({ top: 0 });
  const result = await route.render(page, params);
  if (current !== token) {
    if (typeof result === "function") result();
    return;
  }
  cleanup = typeof result === "function" ? result : null;
}
