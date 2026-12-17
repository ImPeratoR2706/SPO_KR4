import { api } from "../api.js";
import { icon } from "../icons.js";
import { clamp, esc, formatPower, hourLabel, nowHour, qs, timeToHour } from "../utils.js";
import { daylight } from "./sky.js";
function phaseOf(hour) {
    if (hour < 5)
        return "Ночь";
    if (hour < 7)
        return "Рассвет";
    if (hour < 12)
        return "Утро";
    if (hour < 17)
        return "День";
    if (hour < 20.5)
        return "Вечер";
    if (hour < 22)
        return "Закат";
    return "Ночь";
}
export class TimeMachine {
    constructor(container, opts) {
        this.hour = nowHour();
        this.live = true;
        this.cache = new Map();
        this.markers = [];
        this.requested = -1;
        this.el = container;
        this.opts = opts;
        this.render();
        this.bind();
        this.updateThumb();
        this.renderInfo(null);
        this.liveTimer = window.setInterval(() => {
            if (this.live) {
                this.hour = nowHour();
                this.updateThumb();
                this.opts.onChange(this.hour, null);
            }
        }, 30000);
        api
            .timeline(this.hour)
            .then((data) => {
            this.markers = data.markers;
            this.renderMarkers();
        })
            .catch(() => undefined);
    }
    render() {
        const hours = Array.from({ length: 9 }, (_, i) => `<span>${String(i * 3).padStart(2, "0")}</span>`).join("");
        this.el.innerHTML = `<div class="tm">
      <div class="tm-head">
        <div class="tm-title">${icon("history")}<span>Машина времени суток</span><span class="tm-time">--:--</span><span class="tm-phase">—</span></div>
        <div class="tm-controls">
          <button class="btn btn-sm" data-act="play">${icon("play")}<span>Проиграть сутки</span></button>
          <button class="btn btn-sm live" data-act="live">${icon("clock")}<span>Сейчас</span></button>
        </div>
      </div>
      <div class="tm-track" role="slider" aria-label="Время суток" aria-valuemin="0" aria-valuemax="24" tabindex="0">
        <div class="tm-rail"></div><div class="tm-markers"></div><div class="tm-now"></div><div class="tm-thumb">${icon("sun")}</div>
      </div>
      <div class="tm-hours">${hours}</div>
      <div class="tm-info"></div>
    </div>`;
    }
    bind() {
        const track = qs(".tm-track", this.el);
        const hourAt = (clientX) => {
            const r = track.getBoundingClientRect();
            return Math.round(clamp((clientX - r.left) / r.width, 0, 1) * 24 * 12) / 12;
        };
        track.addEventListener("pointerdown", (e) => {
            track.setPointerCapture(e.pointerId);
            track.classList.add("dragging");
            this.stopPlay();
            this.setHour(hourAt(e.clientX));
            const move = (ev) => this.setHour(hourAt(ev.clientX));
            const up = () => {
                track.classList.remove("dragging");
                track.removeEventListener("pointermove", move);
                track.removeEventListener("pointerup", up);
                track.removeEventListener("pointercancel", up);
            };
            track.addEventListener("pointermove", move);
            track.addEventListener("pointerup", up);
            track.addEventListener("pointercancel", up);
        });
        track.addEventListener("keydown", (e) => {
            if (e.key === "ArrowRight")
                this.setHour(clamp(this.hour + 0.25, 0, 24));
            else if (e.key === "ArrowLeft")
                this.setHour(clamp(this.hour - 0.25, 0, 24));
            else
                return;
            e.preventDefault();
        });
        this.el.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-act]");
            if (!btn)
                return;
            if (btn.dataset.act === "live")
                this.goLive();
            if (btn.dataset.act === "play")
                this.togglePlay();
        });
    }
    setHour(hour, immediate = false) {
        this.live = false;
        this.hour = clamp(hour, 0, 24);
        this.updateThumb();
        const key = Math.round(this.hour * 12) / 12;
        const cached = this.cache.get(key);
        if (cached) {
            this.apply(cached);
            return;
        }
        window.clearTimeout(this.fetchTimer);
        this.fetchTimer = window.setTimeout(() => this.load(key), immediate ? 0 : 90);
    }
    async load(key) {
        this.requested = key;
        try {
            const data = await api.timeline(key);
            this.cache.set(key, data);
            if (!this.markers.length) {
                this.markers = data.markers;
                this.renderMarkers();
            }
            if (!this.live && Math.round(this.hour * 12) / 12 === key)
                this.apply(data);
        }
        catch {
            return;
        }
    }
    apply(data) {
        this.renderInfo(data);
        this.renderMarkers();
        this.opts.onChange(this.hour, data);
    }
    goLive() {
        this.stopPlay();
        this.live = true;
        this.hour = nowHour();
        this.updateThumb();
        this.renderInfo(null);
        this.renderMarkers();
        this.opts.onChange(this.hour, null);
    }
    togglePlay() {
        if (this.playTimer !== undefined) {
            this.stopPlay();
            return;
        }
        let h = this.live || this.hour >= 23.75 ? 0 : this.hour;
        const btn = qs("[data-act='play']", this.el);
        if (btn)
            btn.innerHTML = `${icon("pause")}<span>Пауза</span>`;
        const step = () => {
            h = Math.round((h + 0.25) * 4) / 4;
            if (h > 24) {
                this.stopPlay();
                return;
            }
            this.setHour(h, true);
        };
        this.setHour(h, true);
        this.playTimer = window.setInterval(step, 280);
    }
    stopPlay() {
        if (this.playTimer !== undefined)
            window.clearInterval(this.playTimer);
        this.playTimer = undefined;
        const btn = qs("[data-act='play']", this.el);
        if (btn)
            btn.innerHTML = `${icon("play")}<span>Проиграть сутки</span>`;
    }
    updateThumb() {
        const pct = (this.hour / 24) * 100;
        const thumb = qs(".tm-thumb", this.el);
        const now = qs(".tm-now", this.el);
        const track = qs(".tm-track", this.el);
        if (thumb) {
            thumb.style.left = `${pct}%`;
            const night = daylight(this.hour) < 0.35;
            thumb.classList.toggle("night", night);
            thumb.innerHTML = icon(night ? "moon" : "sun");
        }
        if (now)
            now.style.left = `${(nowHour() / 24) * 100}%`;
        if (track)
            track.setAttribute("aria-valuenow", this.hour.toFixed(2));
        const time = qs(".tm-time", this.el);
        const phase = qs(".tm-phase", this.el);
        if (time)
            time.textContent = hourLabel(this.hour);
        if (phase)
            phase.textContent = phaseOf(this.hour);
        qs(".tm-controls .live", this.el)?.classList.toggle("live", this.live);
    }
    renderMarkers() {
        const box = qs(".tm-markers", this.el);
        if (!box)
            return;
        box.innerHTML = this.markers
            .map((m) => {
            const h = m.hour ?? timeToHour(m.time);
            const fired = !this.live && h <= this.hour;
            return `<div class="tm-marker${fired ? " fired" : ""}" style="left:${(h / 24) * 100}%" title="${esc(m.time)} — ${esc(m.name)}"></div>`;
        })
            .join("");
    }
    renderInfo(data) {
        const box = qs(".tm-info", this.el);
        if (!box)
            return;
        if (!data) {
            box.innerHTML = `<span class="tm-event">${icon("info")}Потяните ползунок или нажмите «Проиграть сутки», чтобы увидеть, как дом живёт по расписанию</span>`;
            return;
        }
        const fired = data.fired
            .slice(0, 3)
            .map((f) => `<span class="tm-event"><b>${esc(f.time)}</b>${esc(f.name)}</span>`)
            .join("");
        const next = data.next ? `<span class="tm-event next">Далее <b>${esc(data.next.time)}</b>${esc(data.next.name)}</span>` : "";
        box.innerHTML = `${fired}${next}<span class="tm-event">${icon("zap")}${formatPower(data.power)} · ${data.kelvin} K</span>`;
    }
    destroy() {
        this.stopPlay();
        window.clearInterval(this.liveTimer);
        window.clearTimeout(this.fetchTimer);
    }
}
