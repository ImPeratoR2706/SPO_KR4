import { clamp, qs } from "../utils.js";
const MIN = 10;
const MAX = 30;
const START = 225;
const SWEEP = 270;
const R = 86;
const C = 105;
let uid = 0;
function polar(angle, radius = R) {
    const rad = ((angle - 90) * Math.PI) / 180;
    return [C + radius * Math.cos(rad), C + radius * Math.sin(rad)];
}
function arcPath(from, to) {
    const [x1, y1] = polar(from);
    const [x2, y2] = polar(to);
    const large = to - from > 180 ? 1 : 0;
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${R} ${R} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
function angleOf(value) {
    return START + ((clamp(value, MIN, MAX) - MIN) / (MAX - MIN)) * SWEEP;
}
export function dialHtml() {
    const id = ++uid;
    const ticks = Array.from({ length: 21 }, (_, i) => {
        const a = START + (i / 20) * SWEEP;
        const [x1, y1] = polar(a, R + 14);
        const [x2, y2] = polar(a, R + (i % 5 === 0 ? 21 : 18));
        return `<line class="td-tick" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
    }).join("");
    return `<div class="thermo-dial">
    <svg viewBox="0 0 210 210">
      <defs><linearGradient id="td-g-${id}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" style="stop-color:var(--cool)"/><stop offset="0.55" style="stop-color:var(--good)"/><stop offset="1" style="stop-color:var(--heat)"/></linearGradient></defs>
      ${ticks}
      <path class="td-track" d="${arcPath(START, START + SWEEP)}"/>
      <path class="td-arc" d="" stroke="url(#td-g-${id})"/>
      <circle class="td-cur" r="5"/>
      <circle class="td-knob" r="13"/>
    </svg>
    <div class="thermo-center"><div><div class="tc-label">цель</div><div class="tc-target">--<sup>°</sup></div><div class="tc-current">сейчас --</div></div></div>
    <div class="thermo-fx"><i class="fx-p"></i><i class="fx-p"></i><i class="fx-p"></i><i class="fx-p"></i></div>
  </div>`;
}
export function setDial(dial, target, current, trend, disabled = false) {
    const arc = qs(".td-arc", dial);
    const knob = qs(".td-knob", dial);
    const cur = qs(".td-cur", dial);
    const a = angleOf(target);
    if (arc)
        arc.setAttribute("d", a - START < 0.5 ? "" : arcPath(START, a));
    if (arc)
        arc.style.opacity = disabled ? "0.25" : "1";
    if (knob) {
        const [x, y] = polar(a);
        knob.setAttribute("cx", x.toFixed(2));
        knob.setAttribute("cy", y.toFixed(2));
    }
    if (cur) {
        const [x, y] = polar(angleOf(current), R - 20);
        cur.setAttribute("cx", x.toFixed(2));
        cur.setAttribute("cy", y.toFixed(2));
    }
    const t = qs(".tc-target", dial);
    if (t)
        t.innerHTML = `${target.toFixed(1).replace(".", ",")}<sup>°</sup>`;
    const c = qs(".tc-current", dial);
    if (c)
        c.textContent = `сейчас ${current.toFixed(1).replace(".", ",")}°`;
    dial.style.setProperty("--tc", trend === "heat" ? "var(--heat)" : trend === "cool" ? "var(--cool)" : "var(--good)");
    const fx = qs(".thermo-fx", dial);
    if (fx)
        fx.className = `thermo-fx ${trend === "heat" || trend === "cool" ? trend : ""}`;
}
export function bindDial(dial, onPreview, onCommit) {
    const svg = qs("svg", dial);
    const valueAt = (e) => {
        const rect = svg.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 210 - C;
        const y = ((e.clientY - rect.top) / rect.height) * 210 - C;
        let angle = (Math.atan2(y, x) * 180) / Math.PI + 90;
        if (angle < 0)
            angle += 360;
        let rel = angle - START;
        if (rel < 0)
            rel += 360;
        if (rel > SWEEP)
            rel = rel > SWEEP + (360 - SWEEP) / 2 ? 0 : SWEEP;
        return Math.round((MIN + (rel / SWEEP) * (MAX - MIN)) * 2) / 2;
    };
    let last = 0;
    svg.addEventListener("pointerdown", (e) => {
        if (dial.classList.contains("disabled"))
            return;
        svg.setPointerCapture(e.pointerId);
        dial.classList.add("dragging");
        dial.dataset.dragging = "1";
        last = valueAt(e);
        onPreview(last);
        const move = (ev) => {
            last = valueAt(ev);
            onPreview(last);
        };
        const up = () => {
            dial.classList.remove("dragging");
            delete dial.dataset.dragging;
            svg.removeEventListener("pointermove", move);
            svg.removeEventListener("pointerup", up);
            svg.removeEventListener("pointercancel", up);
            onCommit(last);
        };
        svg.addEventListener("pointermove", move);
        svg.addEventListener("pointerup", up);
        svg.addEventListener("pointercancel", up);
    });
}
export const DIAL_MIN = MIN;
export const DIAL_MAX = MAX;
