import { api, ApiError } from "../api.js";
import { barChart, bindTableToggle, fmt, SERIES, shareBar, tableHtml } from "../components/charts.js";
import { icon, TYPE_ICON } from "../icons.js";
import { store } from "../store.js";
import type { EnergySummary } from "../types.js";
import { closeModal, openModal, toast } from "../ui.js";
import { animateNumber, esc, qs, qsa } from "../utils.js";

type Period = EnergySummary["period"];

const CATEGORY_ORDER = ["climate", "kitchen", "laundry", "light", "media", "air", "sockets", "other"];
const RATING_COLOR: Record<string, string> = { A: "#1fae5b", B: "#7cc242", C: "#c8cf2d", D: "#f2b21b", E: "#ef7a22", F: "#e2412f" };
const PERIOD_KEY = "domovoy-energy-period";

function savedPeriod(): Period {
  try {
    const v = localStorage.getItem(PERIOD_KEY);
    return v === "week" || v === "month" ? v : "day";
  } catch {
    return "day";
  }
}

function rub(n: number): string {
  return `${Math.round(n).toLocaleString("ru-RU")} ₽`;
}

function kwh(n: number, digits = 1): string {
  return `${fmt(n, digits)} кВт·ч`;
}

function categoryColor(key: string): string {
  const i = CATEGORY_ORDER.indexOf(key);
  return SERIES[i >= 0 ? i : SERIES.length - 1];
}

function hbar(label: string, sub: string, value: number, max: number, valueText: string, extra = ""): string {
  const w = max > 0 ? Math.max(1.5, (value / max) * 100) : 0;
  return `<div class="hb-row" tabindex="0"><div class="hb-text"><span class="hb-label">${label}</span>${sub ? `<span class="hb-sub">${esc(sub)}</span>` : ""}</div><div class="hb-track"><i style="width:${w.toFixed(1)}%"></i></div><div class="hb-val"><span class="hb-num">${valueText}</span>${extra}</div></div>`;
}

export function renderEnergy(root: HTMLElement): () => void {
  let period: Period = savedPeriod();
  let data: EnergySummary | null = null;
  let disconnect: (() => void) | null = null;
  let ticks = 0;
  let loading = false;

  root.innerHTML = `
  <div class="toolbar">
    <div class="seg" data-period>
      <button class="seg-btn" data-p="day">${icon("clock")}Сутки</button>
      <button class="seg-btn" data-p="week">${icon("calendar")}Неделя</button>
      <button class="seg-btn" data-p="month">${icon("calendar")}Месяц</button>
    </div>
    <div class="row">
      <span class="muted" data-tariff-note></span>
      ${store.isAdmin ? `<button class="btn btn-ghost btn-sm" data-edit-tariff>${icon("settings")}Тариф и план</button>` : ""}
    </div>
  </div>
  <section class="stats energy-stats">
    <div class="card stat" style="--c: var(--accent-2)"><div class="stat-ico glow">${icon("zap")}</div><div class="grow"><div class="stat-label">Мощность сейчас</div><div class="stat-value"><span data-e="now">0</span><small> кВт</small></div><div class="stat-sub" data-e="now-sub">—</div></div></div>
    <div class="card stat" style="--c: var(--accent)"><div class="stat-ico">${icon("chart")}</div><div class="grow"><div class="stat-label" data-e="total-label">Потреблено</div><div class="stat-value"><span data-e="total">0</span><small> кВт·ч</small></div><div class="stat-sub" data-e="total-sub">—</div></div></div>
    <div class="card stat" style="--c: var(--warn)"><div class="stat-ico">${icon("ruble")}</div><div class="grow"><div class="stat-label">Стоимость</div><div class="stat-value"><span data-e="cost">0</span><small> ₽</small></div><div class="stat-sub" data-e="cost-sub">—</div></div></div>
    <div class="card stat eco-stat" data-e="eco-card"><div class="eco-letter" data-e="eco">—</div><div class="grow"><div class="stat-label">Эко-рейтинг дома</div><div class="eco-scale" data-e="scale"></div><div class="stat-sub" data-e="eco-sub">—</div></div></div>
  </section>
  <section class="card chart-card" data-card="series">
    <div class="card-head"><h2>${icon("chart")}<span data-e="chart-title">Потребление</span></h2><div class="row"><span class="legend-inline"><i class="li-bar"></i>кВт·ч<i class="li-ref"></i>среднее</span><button class="btn btn-ghost btn-sm" data-table-toggle aria-pressed="false">${icon("table")}Таблица</button></div></div>
    <div class="chart-host" data-chart></div>
    <div data-table hidden></div>
  </section>
  <section class="two-col energy-cols">
    <div class="card" data-card="cats">
      <div class="card-head"><h2>${icon("grid")}Структура потребления</h2><button class="btn btn-ghost btn-sm" data-table-toggle aria-pressed="false">${icon("table")}Таблица</button></div>
      <div data-cats></div>
      <div data-table hidden></div>
    </div>
    <div class="card" data-card="rooms">
      <div class="card-head"><h2>${icon("home2")}По комнатам</h2><span class="muted" data-e="rooms-note"></span></div>
      <div class="hb-list" data-rooms></div>
    </div>
  </section>
  <section class="two-col energy-cols">
    <div class="card" data-card="top">
      <div class="card-head"><h2>${icon("plug")}Главные потребители</h2><span class="muted">доля · кВт·ч · ₽</span></div>
      <div class="hb-list" data-top></div>
    </div>
    <div class="card">
      <div class="card-head"><h2>${icon("leaf")}Советы по экономии</h2><span class="badge good" data-e="saving-total" hidden></span></div>
      <div class="tips" data-tips></div>
    </div>
  </section>`;

  const seg = qs<HTMLElement>("[data-period]", root)!;
  const markPeriod = () => qsa<HTMLElement>(".seg-btn", seg).forEach((b) => b.classList.toggle("active", b.dataset.p === period));
  markPeriod();

  const renderChart = () => {
    if (!data) return;
    disconnect?.();
    const unitWord = data.unit === "hour" ? "час" : "день";
    disconnect = barChart(
      qs<HTMLElement>("[data-chart]", root)!,
      data.series.map((p) => ({ label: p.label, value: p.kwh, partial: p.current, hint: p.current ? (data!.unit === "hour" ? "текущий час, ещё идёт" : "сегодня, день ещё идёт") : rub(p.kwh * data!.tariff) })),
      {
        unit: "кВт·ч",
        height: 260,
        average: data.average_kwh,
        averageLabel: `среднее за ${unitWord}`,
      }
    );
  };

  const render = () => {
    if (!data) return;
    const d = data;
    qs("[data-tariff-note]", root)!.textContent = `Тариф ${fmt(d.tariff, 2)} ₽ за кВт·ч`;
    animateNumber(qs<HTMLElement>('[data-e="now"]', root)!, d.power_now / 1000, 2);
    const running = d.top.filter((t) => t.power_now > 30).sort((a, b) => b.power_now - a.power_now)[0];
    qs('[data-e="now-sub"]', root)!.textContent = running ? `Больше всего: ${running.name}` : "Дом в экономном режиме";
    qs('[data-e="total-label"]', root)!.textContent = `Потреблено ${d.period_label}`;
    animateNumber(qs<HTMLElement>('[data-e="total"]', root)!, d.total_kwh, 1);
    const totalSub = qs<HTMLElement>('[data-e="total-sub"]', root)!;
    if (d.change === null) totalSub.textContent = "Нет данных за прошлый период";
    else {
      const down = d.change <= 0;
      totalSub.innerHTML = `<span class="trend ${down ? "down" : "up"}">${icon(down ? "trendDown" : "trendUp")}${down ? "−" : "+"}${fmt(Math.abs(d.change), 1)}%</span> к прошлому периоду`;
    }
    animateNumber(qs<HTMLElement>('[data-e="cost"]', root)!, d.cost, 0);
    qs('[data-e="cost-sub"]', root)!.textContent = `Прогноз на месяц: ${rub(d.forecast_month_cost)}`;

    const letter = d.rating.letter;
    const eco = qs<HTMLElement>('[data-e="eco"]', root)!;
    eco.textContent = letter;
    qs<HTMLElement>('[data-e="eco-card"]', root)!.style.setProperty("--eco", RATING_COLOR[letter] ?? "var(--accent)");
    qs('[data-e="scale"]', root)!.innerHTML = d.rating_scale
      .map((r, i) => `<span class="eco-step${r.letter === letter ? " active" : ""}" style="--eco:${RATING_COLOR[r.letter]}" title="${r.limit === null ? `больше ${fmt(d.rating_scale[i - 1]?.limit ?? 0, 0)}` : `до ${fmt(r.limit, 0)}`} кВт·ч в сутки">${r.letter}</span>`)
      .join("");
    const plan = d.daily_plan;
    const over = d.daily_kwh - plan;
    qs('[data-e="eco-sub"]', root)!.textContent = `${kwh(d.daily_kwh)} в сутки · план ${fmt(plan, 0)}${over > 0 ? ` (превышен на ${fmt(over, 1)})` : ""}`;

    qs('[data-e="chart-title"]', root)!.textContent = d.unit === "hour" ? "Потребление по часам за сутки" : `Потребление по дням ${d.period_label}`;
    renderChart();

    const cats = d.categories.slice().sort((a, b) => CATEGORY_ORDER.indexOf(a.key) - CATEGORY_ORDER.indexOf(b.key));
    shareBar(
      qs<HTMLElement>("[data-cats]", root)!,
      cats.map((c) => ({ key: c.key, label: c.label, value: c.kwh, color: categoryColor(c.key) })),
      { unit: "кВт·ч", extra: (c) => `<span class="sb-cost">${rub(c.value * d.tariff)}</span>` }
    );

    const roomMax = Math.max(...d.rooms.map((r) => r.kwh), 0);
    const roomTotal = d.rooms.reduce((s, r) => s + r.kwh, 0) || 1;
    qs('[data-e="rooms-note"]', root)!.textContent = `всего ${kwh(roomTotal)}`;
    qs("[data-rooms]", root)!.innerHTML = d.rooms
      .map((r) => hbar(esc(r.room_name), "", r.kwh, roomMax, `<b>${fmt(r.kwh, 1)}</b> кВт·ч`, `<small>${fmt((r.kwh / roomTotal) * 100, 0)}%</small>`))
      .join("");

    const topMax = Math.max(...d.top.map((t) => t.kwh), 0);
    qs("[data-top]", root)!.innerHTML = d.top
      .map((t, i) =>
        hbar(
          `<span class="hb-rank">${i + 1}</span><span class="hb-ico">${icon(TYPE_ICON[t.type] ?? "plug")}</span>${esc(t.name)}`,
          `${t.room_name}${t.power_now > 1 ? ` · сейчас ${fmt(t.power_now, 0)} Вт` : ""}`,
          t.kwh,
          topMax,
          `<b>${fmt(t.kwh, 1)}</b> кВт·ч`,
          `<small>${fmt(t.share, 0)}% · ${rub(t.cost)}</small>`
        )
      )
      .join("");

    const saving = d.tips.reduce((s, t) => s + (t.saving ?? 0), 0);
    const badge = qs<HTMLElement>('[data-e="saving-total"]', root)!;
    badge.hidden = saving <= 0;
    badge.textContent = `до ${rub(saving)} в месяц`;
    qs("[data-tips]", root)!.innerHTML = d.tips
      .map(
        (t, i) =>
          `<div class="tip" style="animation-delay:${i * 70}ms"><div class="tip-ico">${icon(t.icon)}</div><div class="grow"><div class="tip-title">${esc(t.title)}</div><div class="tip-text">${esc(t.text)}</div></div>${t.saving ? `<div class="tip-save"><b>−${rub(t.saving)}</b><small>в месяц</small></div>` : ""}</div>`
      )
      .join("");
  };

  const load = async (quiet = false) => {
    if (loading) return;
    loading = true;
    if (!quiet) root.classList.add("is-loading");
    try {
      data = await api.energy(period);
      render();
    } catch (e) {
      if (!quiet) toast(e instanceof ApiError ? e.message : "Не удалось загрузить данные об энергии", "error");
    } finally {
      loading = false;
      root.classList.remove("is-loading");
    }
  };

  seg.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-p]");
    if (!btn || btn.dataset.p === period) return;
    period = btn.dataset.p as Period;
    try {
      localStorage.setItem(PERIOD_KEY, period);
    } catch {
      undefined;
    }
    markPeriod();
    qsa<HTMLElement>("[data-table]", root).forEach((t) => (t.hidden = true));
    qsa<HTMLElement>("[data-table-toggle]", root).forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-pressed", "false");
    });
    load();
  });

  bindTableToggle(qs<HTMLElement>('[data-card="series"]', root)!, () =>
    data
      ? tableHtml(
          [data.unit === "hour" ? "Час" : "День", "кВт·ч", "Стоимость, ₽"],
          data.series.map((p) => [p.label + (p.current ? " (идёт)" : ""), p.kwh, Math.round(p.kwh * data!.tariff)])
        )
      : ""
  );
  bindTableToggle(qs<HTMLElement>('[data-card="cats"]', root)!, () =>
    data ? tableHtml(["Категория", "кВт·ч", "Доля, %", "₽"], data.categories.map((c) => [c.label, c.kwh, c.share, Math.round(c.kwh * data!.tariff)])) : ""
  );

  qs("[data-edit-tariff]", root)?.addEventListener("click", async () => {
    let current = { tariff: data?.tariff ?? 6.5, energy_plan: { daily_kwh: data?.daily_plan ?? 12 } };
    try {
      current = await api.adminSettings();
    } catch {
      undefined;
    }
    const modal = openModal(`<h3>${icon("ruble")}Тариф и план потребления</h3>
      <form class="form-grid" data-form>
        <div class="field"><label for="f-tariff">Тариф, ₽ за кВт·ч</label><input class="input" id="f-tariff" type="number" min="0.5" max="50" step="0.01" required value="${current.tariff}"></div>
        <div class="field"><label for="f-plan">План, кВт·ч в сутки</label><input class="input" id="f-plan" type="number" min="1" max="200" step="0.5" required value="${current.energy_plan.daily_kwh}"></div>
        <p class="muted" style="grid-column:1/-1">Тариф используется для расчёта стоимости и прогноза, план — для эко-рейтинга и советов.</p>
        <div class="modal-actions" style="grid-column:1/-1"><button type="button" class="btn btn-ghost" data-cancel>Отмена</button><button class="btn btn-primary">${icon("save")}Сохранить</button></div>
      </form>`);
    qs("[data-cancel]", modal)!.addEventListener("click", closeModal);
    qs<HTMLFormElement>("[data-form]", modal)!.addEventListener("submit", async (e) => {
      e.preventDefault();
      const tariff = Number(qs<HTMLInputElement>("#f-tariff", modal)!.value);
      const plan = Number(qs<HTMLInputElement>("#f-plan", modal)!.value);
      try {
        await api.adminSaveSettings(tariff, plan);
        closeModal();
        toast("Тариф и план сохранены", "success");
        load(true);
      } catch (err) {
        toast(err instanceof ApiError ? err.message : "Не удалось сохранить", "error");
      }
    });
  });

  store.onTick(() => {
    ticks += 1;
    if (ticks % 12 === 0) load(true);
  });

  load();
  return () => disconnect?.();
}
