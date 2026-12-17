const KEY = "domovoy-theme";
const listeners = new Set();
export function getTheme() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}
function apply(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try {
        localStorage.setItem(KEY, theme);
    }
    catch {
        return;
    }
    finally {
        listeners.forEach((fn) => fn(theme));
    }
}
export function onThemeChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
export function toggleTheme(origin) {
    const next = getTheme() === "dark" ? "light" : "dark";
    const doc = document;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!doc.startViewTransition || reduce || !origin) {
        apply(next);
        return;
    }
    const radius = Math.hypot(Math.max(origin.x, innerWidth - origin.x), Math.max(origin.y, innerHeight - origin.y));
    const transition = doc.startViewTransition(() => apply(next));
    transition.ready
        .then(() => {
        document.documentElement.animate({ clipPath: [`circle(0px at ${origin.x}px ${origin.y}px)`, `circle(${radius}px at ${origin.x}px ${origin.y}px)`] }, { duration: 700, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" });
    })
        .catch(() => undefined);
}
export function themeToggleHtml() {
    return `<button class="theme-toggle" data-theme-toggle title="Сменить тему" aria-label="Сменить тему"><span class="tt-knob"></span><span class="tt-star"></span><span class="tt-star"></span><span class="tt-star"></span></button>`;
}
export function bindThemeToggles(root) {
    root.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const r = btn.getBoundingClientRect();
            toggleTheme({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
        });
    });
}
