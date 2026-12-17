import { api } from "../api.js";
import { icon } from "../icons.js";
import { esc, qs, qsa } from "../utils.js";
const PLACEHOLDERS = [
    { title: "Гостиная", g: "linear-gradient(135deg, #3b2a8f, #7c5cff 55%, #22d3ee)" },
    { title: "Кухня", g: "linear-gradient(135deg, #8f3b2a, #ff7a45 55%, #ffb547)" },
    { title: "Спальня", g: "linear-gradient(135deg, #1b2a6b, #4f7cff 55%, #a78bff)" },
    { title: "Фасад дома", g: "linear-gradient(135deg, #0f5c4d, #2ed3a5 55%, #9be8ff)" },
];
const INTERVAL = 5500;
export class Slideshow {
    constructor(container) {
        this.index = 0;
        this.count = 0;
        this.paused = false;
        this.el = container;
        this.el.innerHTML = `<div class="ss-stage"><div class="skeleton" style="position:absolute;inset:0"></div></div>`;
        api
            .gallery()
            .then((photos) => this.render(photos))
            .catch(() => this.render([]));
    }
    render(photos) {
        const slides = photos.length
            ? photos.map((p) => `<div class="ss-slide"><img class="ss-img" src="${esc(p.url)}" alt="${esc(p.title)}" loading="lazy"><div class="ss-caption">${esc(p.title)}</div></div>`)
            : PLACEHOLDERS.map((p, i) => `<div class="ss-slide"><div class="ss-placeholder" style="--g:${p.g}"><div>${icon("image")}<strong>${esc(p.title)}</strong><p>Место для фотографии ${i + 1}. Положите изображения в папку <span class="mono">frontend/dist/photos</span> — они появятся здесь автоматически.</p></div></div></div>`);
        this.count = slides.length;
        this.el.innerHTML = `<div class="ss-stage" tabindex="0" aria-roledescription="карусель">
      ${slides.join("")}
      <div class="ss-progress"></div>
      <button class="ss-nav prev" aria-label="Предыдущее фото">${icon("chevronLeft")}</button>
      <button class="ss-nav next" aria-label="Следующее фото">${icon("chevronRight")}</button>
      <div class="ss-dots">${slides.map((_, i) => `<button class="ss-dot" data-i="${i}" aria-label="Слайд ${i + 1}"></button>`).join("")}</div>
    </div>`;
        this.bind();
        this.go(0);
    }
    bind() {
        const stage = qs(".ss-stage", this.el);
        stage.addEventListener("click", (e) => {
            const t = e.target;
            if (t.closest(".prev"))
                this.go(this.index - 1);
            else if (t.closest(".next"))
                this.go(this.index + 1);
            else {
                const dot = t.closest(".ss-dot");
                if (dot)
                    this.go(Number(dot.dataset.i));
            }
        });
        stage.addEventListener("keydown", (e) => {
            if (e.key === "ArrowLeft")
                this.go(this.index - 1);
            if (e.key === "ArrowRight")
                this.go(this.index + 1);
        });
        stage.addEventListener("mouseenter", () => {
            this.paused = true;
            window.clearTimeout(this.timer);
            qs(".ss-progress", this.el)?.classList.remove("run");
        });
        stage.addEventListener("mouseleave", () => {
            this.paused = false;
            this.go(this.index);
        });
        let startX = 0;
        stage.addEventListener("touchstart", (e) => (startX = e.touches[0].clientX), { passive: true });
        stage.addEventListener("touchend", (e) => {
            const dx = e.changedTouches[0].clientX - startX;
            if (Math.abs(dx) > 40)
                this.go(this.index + (dx < 0 ? 1 : -1));
        });
    }
    go(i) {
        if (!this.count)
            return;
        this.index = (i + this.count) % this.count;
        qsa(".ss-slide", this.el).forEach((s, n) => s.classList.toggle("active", n === this.index));
        qsa(".ss-dot", this.el).forEach((s, n) => s.classList.toggle("active", n === this.index));
        const bar = qs(".ss-progress", this.el);
        window.clearTimeout(this.timer);
        if (bar) {
            bar.classList.remove("run");
            void bar.offsetWidth;
            if (!this.paused) {
                bar.style.animationDuration = `${INTERVAL}ms`;
                bar.classList.add("run");
            }
        }
        if (!this.paused)
            this.timer = window.setTimeout(() => this.go(this.index + 1), INTERVAL);
    }
    destroy() {
        window.clearTimeout(this.timer);
    }
}
