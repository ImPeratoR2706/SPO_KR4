import { api } from "../api.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import type { HomeEvent } from "../types.js";
import { esc, fullTime, qs, qsa } from "../utils.js";
import { eventRow } from "./dashboard.js";

const KINDS: Array<[string, string]> = [["", "Все"], ["info", "Информация"], ["success", "Успешно"], ["warning", "Предупреждения"], ["danger", "Тревоги"]];
const SOURCES: Array<[string, string]> = [["", "Все источники"], ["user", "Пользователи"], ["scene", "Сценарии"], ["automation", "Расписания"], ["assistant", "Помощник"], ["system", "Система"]];

export async function renderEvents(root: HTMLElement): Promise<void> {
  let kind = "";
  let source = "";
  let limit = 50;
  let lastTop = 0;
  root.innerHTML = `
    <div class="card" style="padding:14px 16px"><div class="stack" style="gap:10px">
      <div class="filters" data-kind>${KINDS.map(([k, l]) => `<button class="chip${k === "" ? " active" : ""}" data-key="${k}">${esc(l)}</button>`).join("")}</div>
      <div class="filters" data-source>${SOURCES.map(([k, l]) => `<button class="chip${k === "" ? " active" : ""}" data-key="${k}">${esc(l)}</button>`).join("")}</div>
    </div></div>
    <div class="card"><div class="feed" data-feed></div><div class="row" style="justify-content:center;margin-top:12px"><button class="btn btn-ghost" data-more>${icon("refresh")}Показать ещё</button></div></div>`;
  const feed = qs<HTMLElement>("[data-feed]", root)!;
  const more = qs<HTMLButtonElement>("[data-more]", root)!;

  const load = async (animate = false) => {
    let events: HomeEvent[] = [];
    try {
      events = await api.events(limit, kind || undefined, source || undefined);
    } catch {
      return;
    }
    feed.innerHTML = events.length
      ? events.map((e) => eventRow(e, animate && e.id > lastTop).replace('class="feed-meta">', `class="feed-meta" title="${fullTime(e.created_at)}">`)).join("")
      : `<div class="empty">${icon("list")}<p>Событий по выбранному фильтру нет</p></div>`;
    lastTop = events.length ? Math.max(lastTop, events[0].id) : lastTop;
    more.hidden = events.length < limit;
  };

  root.addEventListener("click", (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLElement>(".chip[data-key]");
    if (chip) {
      const box = chip.parentElement!;
      qsa(".chip", box).forEach((c) => c.classList.toggle("active", c === chip));
      if (box.hasAttribute("data-kind")) kind = chip.dataset.key || "";
      else source = chip.dataset.key || "";
      limit = 50;
      load();
    }
    if ((e.target as HTMLElement).closest("[data-more]")) {
      limit += 50;
      load();
    }
  });

  store.onTick(() => load(true));
  await load();
}
