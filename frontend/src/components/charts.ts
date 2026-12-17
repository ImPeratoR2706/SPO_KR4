import { clamp, esc } from "../utils.js";

export interface BarDatum {
  label: string;
  value: number;
  hint?: string;
  partial?: boolean;
}

export interface LinePoint {
  t: number;
  v: number;
}

export interface LineSeries {
  key: string;
  name: string;
  color: string;
  points: LinePoint[];
}

function niceMax(max: number, ticks = 4): { max: number; step: number } {
  if (max <= 0) return { max: 1, step: 0.25 };
  const raw = max / ticks;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / pow;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * pow;
  return { max: Math.ceil(max / step) * step, step };
}

export function fmt(n: number, digits = 1): string {
  const d = Math.abs(n) >= 100 ? 0 : digits;
  return n.toFixed(d).replace(".", ",");
}

function tipEl(host: HTMLElement): HTMLElement {
  let tip = host.querySelector<HTMLElement>(":scope > .chart-tip");
  if (!tip) {
    tip = document.createElement("div");
    tip.className = "chart-tip";
    host.appendChild(tip);
  }
  return tip;
}

function placeTip(host: HTMLElement, tip: HTMLElement, x: number, y: number): void {
  const w = tip.offsetWidth;
  const left = clamp(x - w / 2, 4, host.clientWidth - w - 4);
  tip.style.left = `${left}px`;
  tip.style.top = `${Math.max(4, y - tip.offsetHeight - 12)}px`;
  tip.classList.add("show");
}

function observe(host: HTMLElement, draw: () => void): () => void {
  let width = host.clientWidth;
  const ro = new ResizeObserver(() => {
    if (Math.abs(host.clientWidth - width) > 4) {
      width = host.clientWidth;
      draw();
    }
  });
  ro.observe(host);
  return () => ro.disconnect();
}

export function barChart(host: HTMLElement, data: BarDatum[], opts: { unit: string; height?: number; average?: number; averageLabel?: string; format?: (d: BarDatum) => string }): () => void {
  const draw = () => {
    const width = Math.max(280, host.clientWidth);
    const height = opts.height ?? 250;
    const m = { top: 18, right: 12, bottom: 28, left: 46 };
    const pw = width - m.left - m.right;
    const ph = height - m.top - m.bottom;
    const maxVal = Math.max(...data.map((d) => d.value), opts.average ?? 0);
    const scale = niceMax(maxVal * 1.08);
    const y = (v: number) => m.top + ph - (v / scale.max) * ph;
    const band = pw / Math.max(1, data.length);
    const bw = Math.min(24, Math.max(4, band * 0.62));
    const every = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(pw / 46))));
    let grid = "";
    for (let v = 0; v <= scale.max + 1e-9; v += scale.step) {
      const yy = y(v).toFixed(1);
      grid += `<line class="ch-grid" x1="${m.left}" x2="${width - m.right}" y1="${yy}" y2="${yy}"/><text class="ch-tick" x="${m.left - 8}" y="${yy}" dy="0.32em" text-anchor="end">${fmt(v, scale.step < 1 ? 1 : 0)}</text>`;
    }
    let bars = "";
    let labels = "";
    let hits = "";
    data.forEach((d, i) => {
      const cx = m.left + band * i + band / 2;
      const top = y(d.value);
      const h = Math.max(0, m.top + ph - top);
      const r = Math.min(4, h, bw / 2);
      const x0 = cx - bw / 2;
      const base = m.top + ph;
      const path = h <= 0.5 ? "" : `M${x0},${base} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x0 + bw - r} Q${x0 + bw},${top} ${x0 + bw},${top + r} V${base} Z`;
      bars += `<path class="ch-bar${d.partial ? " partial" : ""}" data-i="${i}" d="${path}" style="animation-delay:${Math.min(i * 18, 500)}ms"/>`;
      if (i % every === 0 || i === data.length - 1) labels += `<text class="ch-tick" x="${cx}" y="${height - 8}" text-anchor="middle">${esc(d.label)}</text>`;
      hits += `<rect class="ch-hit" data-i="${i}" x="${m.left + band * i}" y="${m.top}" width="${band}" height="${ph}"/>`;
    });
    let avg = "";
    if (opts.average !== undefined && opts.average > 0) {
      const ay = y(opts.average).toFixed(1);
      avg = `<line class="ch-ref" x1="${m.left}" x2="${width - m.right}" y1="${ay}" y2="${ay}"/><text class="ch-ref-label" x="${width - m.right}" y="${Number(ay) - 6}" text-anchor="end">${esc(opts.averageLabel ?? "среднее")} ${fmt(opts.average, 2)} ${esc(opts.unit)}</text>`;
    }
    host.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Столбчатая диаграмма"><line class="ch-axis" x1="${m.left}" x2="${width - m.right}" y1="${m.top + ph}" y2="${m.top + ph}"/>${grid}<g class="ch-bars">${bars}</g>${avg}${labels}<g>${hits}</g></svg>`;
    const tip = tipEl(host);
    const svg = host.querySelector("svg")!;
    svg.addEventListener("pointermove", (e) => {
      const hit = (e.target as Element).closest<SVGRectElement>(".ch-hit");
      if (!hit) return;
      const i = Number(hit.dataset.i);
      const d = data[i];
      svg.querySelectorAll(".ch-bar").forEach((b) => b.classList.toggle("dim", (b as SVGElement).dataset.i !== String(i)));
      tip.innerHTML = opts.format ? opts.format(d) : `<b>${esc(d.label)}</b>${fmt(d.value, 2)} ${esc(opts.unit)}${d.hint ? `<br><span>${esc(d.hint)}</span>` : ""}`;
      const rect = svg.getBoundingClientRect();
      const scaleX = rect.width / width;
      placeTip(host, tip, (m.left + band * i + band / 2) * scaleX, y(d.value) * (rect.height / height));
    });
    svg.addEventListener("pointerleave", () => {
      tip.classList.remove("show");
      svg.querySelectorAll(".ch-bar").forEach((b) => b.classList.remove("dim"));
    });
  };
  draw();
  return observe(host, draw);
}

export function lineChart(host: HTMLElement, series: LineSeries[], opts: { unit: string; height?: number; digits?: number; hidden?: Set<string> }): () => void {
  const hidden = opts.hidden ?? new Set<string>();
  const draw = () => {
    const visible = series.filter((s) => !hidden.has(s.key) && s.points.length);
    const width = Math.max(280, host.clientWidth);
    const height = opts.height ?? 280;
    const m = { top: 16, right: width < 520 ? 14 : 96, bottom: 28, left: 42 };
    const pw = width - m.left - m.right;
    const ph = height - m.top - m.bottom;
    const all = (visible.length ? visible : series).flatMap((s) => s.points);
    if (!all.length) {
      host.innerHTML = `<div class="empty">Нет данных за период</div>`;
      return;
    }
    const t0 = Math.min(...all.map((p) => p.t));
    const t1 = Math.max(...all.map((p) => p.t));
    let lo = Math.min(...all.map((p) => p.v));
    let hi = Math.max(...all.map((p) => p.v));
    const pad = Math.max(0.5, (hi - lo) * 0.15);
    lo = Math.floor((lo - pad) * 2) / 2;
    hi = Math.ceil((hi + pad) * 2) / 2;
    const x = (t: number) => m.left + ((t - t0) / Math.max(1, t1 - t0)) * pw;
    const y = (v: number) => m.top + ph - ((v - lo) / Math.max(0.001, hi - lo)) * ph;
    const range = hi - lo;
    const step = range <= 3 ? 0.5 : range <= 6 ? 1 : range <= 15 ? 2 : range <= 40 ? 5 : 10;
    let grid = "";
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
      const yy = y(v).toFixed(1);
      grid += `<line class="ch-grid" x1="${m.left}" x2="${m.left + pw}" y1="${yy}" y2="${yy}"/><text class="ch-tick" x="${m.left - 8}" y="${yy}" dy="0.32em" text-anchor="end">${fmt(v, step < 1 ? 1 : 0)}</text>`;
    }
    const spanH = (t1 - t0) / 3600000;
    const tickH = spanH <= 8 ? 1 : spanH <= 26 ? 3 : 6;
    let xt = "";
    const first = new Date(t0);
    first.setMinutes(0, 0, 0);
    for (let t = first.getTime() + 3600000; t <= t1; t += 3600000) {
      const d = new Date(t);
      if (d.getHours() % tickH !== 0) continue;
      const xx = x(t);
      if (xx < m.left + 12 || xx > m.left + pw - 12) continue;
      xt += `<text class="ch-tick" x="${xx.toFixed(1)}" y="${height - 8}" text-anchor="middle">${String(d.getHours()).padStart(2, "0")}:00</text>`;
    }
    let lines = "";
    let ends = "";
    const endYs: Array<{ y: number; s: LineSeries; v: number }> = [];
    visible.forEach((s) => {
      const d = s.points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
      lines += `<path class="ch-line" d="${d}" style="stroke:${s.color}" pathLength="1"/>`;
      const last = s.points[s.points.length - 1];
      ends += `<circle class="ch-end" cx="${x(last.t).toFixed(1)}" cy="${y(last.v).toFixed(1)}" r="4" style="fill:${s.color}"/>`;
      endYs.push({ y: y(last.v), s, v: last.v });
    });
    let labels = "";
    if (m.right > 40) {
      endYs.sort((a, b) => a.y - b.y);
      const spaced = endYs.every((e, i) => i === 0 || e.y - endYs[i - 1].y >= 15);
      if (spaced) {
        endYs.forEach((e) => {
          labels += `<text class="ch-end-label" x="${m.left + pw + 10}" y="${e.y.toFixed(1)}" dy="0.32em">${esc(e.s.name)} ${fmt(e.v, opts.digits ?? 1)}${esc(opts.unit)}</text>`;
        });
      }
    }
    host.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="График"><line class="ch-axis" x1="${m.left}" x2="${m.left + pw}" y1="${m.top + ph}" y2="${m.top + ph}"/>${grid}${xt}<g>${lines}</g><g>${ends}</g>${labels}<line class="ch-cross" x1="0" x2="0" y1="${m.top}" y2="${m.top + ph}"/><g class="ch-dots"></g><rect class="ch-hit" x="${m.left}" y="${m.top}" width="${pw}" height="${ph}"/></svg>`;
    const svg = host.querySelector("svg")!;
    const tip = tipEl(host);
    const cross = svg.querySelector<SVGLineElement>(".ch-cross")!;
    const dots = svg.querySelector<SVGGElement>(".ch-dots")!;
    svg.addEventListener("pointermove", (e) => {
      const rect = svg.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / rect.width) * width;
      if (sx < m.left || sx > m.left + pw) return;
      const t = t0 + ((sx - m.left) / pw) * (t1 - t0);
      const rows: string[] = [];
      let dotsHtml = "";
      let cx = sx;
      visible.forEach((s) => {
        let best = s.points[0];
        for (const p of s.points) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
        cx = x(best.t);
        dotsHtml += `<circle class="ch-end" cx="${x(best.t).toFixed(1)}" cy="${y(best.v).toFixed(1)}" r="4" style="fill:${s.color}"/>`;
        rows.push(`<div class="tip-row"><i style="background:${s.color}"></i>${esc(s.name)}<b>${fmt(best.v, opts.digits ?? 1)}${esc(opts.unit)}</b></div>`);
      });
      cross.setAttribute("x1", cx.toFixed(1));
      cross.setAttribute("x2", cx.toFixed(1));
      cross.classList.add("show");
      dots.innerHTML = dotsHtml;
      const d = new Date(t);
      tip.innerHTML = `<b>${d.toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</b>${rows.join("")}`;
      placeTip(host, tip, cx * (rect.width / width), m.top * (rect.height / height) + 40);
    });
    svg.addEventListener("pointerleave", () => {
      tip.classList.remove("show");
      cross.classList.remove("show");
      dots.innerHTML = "";
    });
  };
  draw();
  const stop = observe(host, draw);
  (host as HTMLElement & { redraw?: () => void }).redraw = draw;
  return stop;
}

export function sparkline(host: HTMLElement, points: LinePoint[], opts: { unit: string; target?: number }): void {
  if (points.length < 2) {
    host.innerHTML = "";
    return;
  }
  const width = 260;
  const height = 56;
  const pad = 4;
  const vals = points.map((p) => p.v).concat(opts.target !== undefined ? [opts.target] : []);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (hi - lo < 1) {
    lo -= 0.5;
    hi += 0.5;
  }
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const x = (t: number) => pad + ((t - t0) / Math.max(1, t1 - t0)) * (width - pad * 2);
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (height - pad * 2);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(t1).toFixed(1)},${height} L${x(t0).toFixed(1)},${height} Z`;
  const last = points[points.length - 1];
  const target = opts.target !== undefined ? `<line class="sp-target" x1="0" x2="${width}" y1="${y(opts.target).toFixed(1)}" y2="${y(opts.target).toFixed(1)}"/>` : "";
  host.innerHTML = `<svg class="spark-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-label="Температура за сутки">${target}<path class="sp-area" d="${area}"/><path class="sp-line" d="${line}" pathLength="1"/><circle class="sp-dot" cx="${x(last.t).toFixed(1)}" cy="${y(last.v).toFixed(1)}" r="3.5"/><line class="sp-cross" y1="0" y2="${height}"/></svg>`;
  const svg = host.querySelector("svg")!;
  const tip = tipEl(host);
  const cross = svg.querySelector<SVGLineElement>(".sp-cross")!;
  svg.addEventListener("pointermove", (e) => {
    const rect = svg.getBoundingClientRect();
    const t = t0 + ((e.clientX - rect.left) / rect.width) * (t1 - t0);
    let best = points[0];
    for (const p of points) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    const px = (x(best.t) / width) * rect.width;
    cross.setAttribute("x1", String(x(best.t)));
    cross.setAttribute("x2", String(x(best.t)));
    cross.classList.add("show");
    const d = new Date(best.t);
    tip.innerHTML = `<b>${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}</b>${fmt(best.v)}${esc(opts.unit)}`;
    placeTip(host, tip, px, (y(best.v) / height) * rect.height);
  });
  svg.addEventListener("pointerleave", () => {
    tip.classList.remove("show");
    cross.classList.remove("show");
  });
}

export interface ShareDatum {
  key: string;
  label: string;
  value: number;
  color: string;
}

export function shareBar(host: HTMLElement, data: ShareDatum[], opts: { unit: string; extra?: (d: ShareDatum) => string }): void {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const segs = data
    .filter((d) => d.value > 0)
    .map((d) => {
      const share = (d.value / total) * 100;
      return `<div class="sb-seg" data-key="${esc(d.key)}" style="flex:${share} 1 0;background:${d.color}" tabindex="0" aria-label="${esc(d.label)}: ${fmt(d.value, 2)} ${esc(opts.unit)}, ${fmt(share, 0)}%">${share >= 9 ? `<span>${fmt(share, 0)}%</span>` : ""}</div>`;
    })
    .join("");
  const legend = data
    .map((d) => {
      const share = (d.value / total) * 100;
      return `<div class="sb-item" data-key="${esc(d.key)}"><i style="background:${d.color}"></i><span class="sb-name">${esc(d.label)}</span><span class="sb-val">${fmt(d.value, 1)} ${esc(opts.unit)}</span><span class="sb-share">${fmt(share, 0)}%</span>${opts.extra ? opts.extra(d) : ""}</div>`;
    })
    .join("");
  host.innerHTML = `<div class="sb-bar">${segs}</div><div class="sb-legend">${legend}</div>`;
  const tip = tipEl(host);
  host.querySelectorAll<HTMLElement>(".sb-seg").forEach((seg) => {
    const show = () => {
      const d = data.find((x) => x.key === seg.dataset.key)!;
      tip.innerHTML = `<b>${esc(d.label)}</b>${fmt(d.value, 2)} ${esc(opts.unit)} · ${fmt((d.value / total) * 100, 0)}%`;
      const hr = host.getBoundingClientRect();
      const r = seg.getBoundingClientRect();
      placeTip(host, tip, r.left - hr.left + r.width / 2, r.top - hr.top);
      host.querySelectorAll(".sb-item").forEach((it) => it.classList.toggle("hl", (it as HTMLElement).dataset.key === d.key));
    };
    seg.addEventListener("pointerenter", show);
    seg.addEventListener("focus", show);
    const hide = () => {
      tip.classList.remove("show");
      host.querySelectorAll(".sb-item").forEach((it) => it.classList.remove("hl"));
    };
    seg.addEventListener("pointerleave", hide);
    seg.addEventListener("blur", hide);
  });
}

export function tableHtml(columns: string[], rows: Array<Array<string | number>>): string {
  return `<div class="table-wrap chart-table"><table class="data"><thead><tr>${columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${esc(typeof c === "number" ? fmt(c, 2) : c)}</td>`).join("")}</tr>`)
    .join("")}</tbody></table></div>`;
}

export function bindTableToggle(card: HTMLElement, render: () => string): void {
  const btn = card.querySelector<HTMLElement>("[data-table-toggle]");
  const box = card.querySelector<HTMLElement>("[data-table]");
  if (!btn || !box) return;
  btn.addEventListener("click", () => {
    const open = box.hidden === true;
    box.hidden = !open;
    if (open) box.innerHTML = render();
    btn.classList.toggle("active", open);
    btn.setAttribute("aria-pressed", String(open));
  });
}

export const SERIES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)", "var(--s7)", "var(--s8)"];
