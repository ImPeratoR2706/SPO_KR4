import { mountAssistant } from "./components/assistant.js";
import { icon } from "./icons.js";
import { store } from "./store.js";
import { bindThemeToggles, themeToggleHtml } from "./theme.js";
import { esc, pad, qs, qsa } from "./utils.js";

export interface NavItem {
  path: string;
  label: string;
  short: string;
  icon: string;
  admin?: boolean;
}

export const NAV: NavItem[] = [
  { path: "/", label: "Главная", short: "Главная", icon: "home" },
  { path: "/lighting", label: "Освещение", short: "Свет", icon: "bulb" },
  { path: "/climate", label: "Климат", short: "Климат", icon: "thermo" },
  { path: "/energy", label: "Энергия", short: "Энергия", icon: "zap" },
  { path: "/devices", label: "Устройства", short: "Приборы", icon: "grid" },
  { path: "/automation", label: "Сценарии и расписания", short: "Сцены", icon: "sparkles" },
  { path: "/events", label: "Журнал событий", short: "Журнал", icon: "list" },
  { path: "/admin", label: "Администрирование", short: "Админ", icon: "settings", admin: true },
];

let clockTimer: number | undefined;
let logoutHandler: () => void = () => undefined;

export function onLogout(handler: () => void): void {
  logoutHandler = handler;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

export function ensureShell(): HTMLElement {
  const existing = qs<HTMLElement>("#content");
  if (existing) return existing;
  const root = qs<HTMLElement>("#root")!;
  const user = store.user!;
  const items = NAV.filter((n) => !n.admin || store.isAdmin);
  const navLinks = items
    .map((n) => `${n.admin ? '<div class="nav-sep">Управление системой</div>' : ""}<a class="nav-link" href="#${n.path}" data-path="${n.path}">${icon(n.icon)}<span>${esc(n.label)}</span></a>`)
    .join("");
  const bottom = items.map((n) => `<a href="#${n.path}" data-path="${n.path}">${icon(n.icon)}<span>${esc(n.short)}</span></a>`).join("");
  root.innerHTML = `<div class="app">
    <aside class="sidebar">
      <a class="brand" href="#/"><span class="brand-mark">${icon("logo")}</span><span><div class="brand-name">Домовой</div><div class="brand-sub">система управления умным домом</div></span></a>
      <nav class="nav">${navLinks}</nav>
      <div class="sidebar-foot">
        <div class="user-card"><div class="avatar">${esc(initials(user.full_name))}</div><div class="grow"><div class="user-name">${esc(user.full_name)}</div><div class="user-role">${user.role === "admin" ? "Администратор" : "Жилец"}</div></div><button class="icon-btn" data-logout title="Выйти" aria-label="Выйти">${icon("logout")}</button></div>
      </div>
    </aside>
    <div class="main">
      <header class="topbar">
        <div class="topbar-title"><h1 data-title></h1><div class="topbar-sub" data-sub></div></div>
        <div class="topbar-actions"><div class="clock" data-clock></div>${themeToggleHtml()}<button class="icon-btn only-mobile" data-logout title="Выйти" aria-label="Выйти">${icon("logout")}</button></div>
      </header>
      <main class="content" id="content"></main>
    </div>
    <nav class="bottom-nav">${bottom}</nav>
  </div>`;
  bindThemeToggles(root);
  mountAssistant(qs<HTMLElement>(".app", root)!);
  qsa("[data-logout]", root).forEach((b) => b.addEventListener("click", () => logoutHandler()));
  const clock = qs<HTMLElement>("[data-clock]", root)!;
  const tick = () => {
    const d = new Date();
    clock.innerHTML = `${pad(d.getHours())}<b>:</b>${pad(d.getMinutes())}`;
  };
  tick();
  window.clearInterval(clockTimer);
  clockTimer = window.setInterval(tick, 1000);
  return qs<HTMLElement>("#content", root)!;
}

export function setActive(path: string, title: string, sub: string): void {
  qsa<HTMLElement>("[data-path]").forEach((a) => a.classList.toggle("active", a.dataset.path === path));
  const t = qs("[data-title]");
  if (t) t.textContent = title;
  const s = qs("[data-sub]");
  if (s) s.textContent = sub;
  document.title = `${title} · Домовой`;
}

export function destroyShell(): void {
  window.clearInterval(clockTimer);
  const root = qs<HTMLElement>("#root");
  if (root) root.innerHTML = "";
}
