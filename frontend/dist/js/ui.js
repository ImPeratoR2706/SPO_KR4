import { icon } from "./icons.js";
import { esc, qs } from "./utils.js";
const TOAST_ICON = {
    info: "info",
    success: "check",
    error: "alert",
    warning: "alert",
};
export function toast(message, kind = "info") {
    const root = qs("#toasts");
    if (!root)
        return;
    const el = document.createElement("div");
    el.className = `toast ${kind}`;
    el.innerHTML = `${icon(TOAST_ICON[kind])}<span>${esc(message)}</span>`;
    root.appendChild(el);
    window.setTimeout(() => {
        el.classList.add("out");
        window.setTimeout(() => el.remove(), 350);
    }, 3200);
}
export function closeModal() {
    const root = qs("#modal-root");
    if (root)
        root.innerHTML = "";
}
export function openModal(content) {
    const root = qs("#modal-root");
    root.innerHTML = `<div class="modal-overlay"><div class="modal" role="dialog" aria-modal="true">${content}</div></div>`;
    const overlay = root.firstElementChild;
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay)
            closeModal();
    });
    return overlay.firstElementChild;
}
export function confirmDialog(title, text, okLabel = "Подтвердить", danger = false) {
    return new Promise((resolve) => {
        const modal = openModal(`<h3>${esc(title)}</h3><p class="soft">${esc(text)}</p>` +
            `<div class="modal-actions"><button class="btn btn-ghost" data-r="0">Отмена</button>` +
            `<button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-r="1">${esc(okLabel)}</button></div>`);
        const done = (value) => {
            closeModal();
            document.removeEventListener("keydown", onKey);
            resolve(value);
        };
        const onKey = (e) => {
            if (e.key === "Escape")
                done(false);
        };
        document.addEventListener("keydown", onKey);
        modal.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-r]");
            if (btn)
                done(btn.dataset.r === "1");
        });
        modal.querySelector("[data-r='1']").focus();
    });
}
export function switchHtml(checked, attrs = "", label = "Переключить") {
    return `<label class="switch" title="${esc(label)}"><input type="checkbox" ${checked ? "checked" : ""} ${attrs} aria-label="${esc(label)}"><span class="switch-track"></span></label>`;
}
