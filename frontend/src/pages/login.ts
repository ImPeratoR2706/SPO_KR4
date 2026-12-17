import { api, ApiError } from "../api.js";
import { skySvg, updateSky } from "../components/sky.js";
import { icon } from "../icons.js";
import { bindThemeToggles, themeToggleHtml } from "../theme.js";
import type { Session } from "../types.js";
import { nowHour, qs, qsa } from "../utils.js";

let skyTimer: number | undefined;

function emit(session: Session): void {
  window.clearInterval(skyTimer);
  window.dispatchEvent(new CustomEvent<Session>("domovoy:login", { detail: session }));
}

export function renderLogin(): void {
  const root = qs<HTMLElement>("#root")!;
  document.title = "Вход · Домовой";
  root.innerHTML = `<div class="auth">
    <section class="auth-art">
      <div class="hero-sky">${skySvg()}</div>
      <a class="brand" href="#/" style="color:#fff"><span class="brand-mark">${icon("logo")}</span><span><div class="brand-name">Домовой</div><div class="brand-sub" style="color:rgba(255,255,255,.75)">система управления умным домом</div></span></a>
      <div>
        <h1>Ваш дом слушается с полуслова</h1>
        <p>Свет, климат, шторы, безопасность и бытовая техника — на живом плане квартиры. А машина времени покажет, как дом проживёт сутки по вашему расписанию.</p>
      </div>
      <div class="auth-features">
        <span class="auth-feature">${icon("bulb")}Освещение</span>
        <span class="auth-feature">${icon("thermo")}Климат</span>
        <span class="auth-feature">${icon("shield")}Безопасность</span>
        <span class="auth-feature">${icon("history")}Машина времени</span>
      </div>
    </section>
    <section class="auth-side">
      <div class="auth-top">${themeToggleHtml()}</div>
      <div class="card auth-card">
        <div class="tabs"><button class="tab active" data-tab="login">${icon("user")}Вход</button><button class="tab" data-tab="register">${icon("plus")}Регистрация</button></div>
        <form class="stack" data-form="login">
          <div><h2>С возвращением!</h2><p class="muted">Войдите, чтобы управлять домом</p></div>
          <div class="field"><label for="l-email">Email</label><input class="input" id="l-email" name="email" type="email" autocomplete="username" required placeholder="you@example.com"></div>
          <div class="field"><label for="l-pass">Пароль</label><input class="input" id="l-pass" name="password" type="password" autocomplete="current-password" required placeholder="••••••••"></div>
          <div class="form-error" data-error></div>
          <button class="btn btn-primary btn-block" type="submit">${icon("logout")}Войти</button>
        </form>
        <form class="stack" data-form="register" hidden>
          <div><h2>Новый жилец</h2><p class="muted">Создайте учётную запись жильца</p></div>
          <div class="field"><label for="r-name">Имя и фамилия</label><input class="input" id="r-name" name="full_name" required minlength="2" placeholder="Иван Петров"></div>
          <div class="field"><label for="r-email">Email</label><input class="input" id="r-email" name="email" type="email" required placeholder="you@example.com"></div>
          <div class="field"><label for="r-pass">Пароль</label><input class="input" id="r-pass" name="password" type="password" minlength="6" required placeholder="не короче 6 символов"></div>
          <div class="form-error" data-error></div>
          <button class="btn btn-primary btn-block" type="submit">${icon("check")}Создать аккаунт</button>
        </form>
        <div class="divider">быстрый демо-вход</div>
        <div class="demo-row">
          <button class="demo-btn" data-demo="resident"><b>${"Жилец"}</b><span>resident@smarthome.demo</span></button>
          <button class="demo-btn" data-demo="admin"><b>Администратор</b><span>admin@smarthome.demo</span></button>
        </div>
      </div>
    </section>
  </div>`;
  bindThemeToggles(root);

  const sky = qs<HTMLElement>(".auth-art .hero-sky", root)!;
  let hour = nowHour();
  updateSky(sky, hour, new Set(["living", "kitchen"]));
  window.clearInterval(skyTimer);
  skyTimer = window.setInterval(() => {
    if (!sky.isConnected) {
      window.clearInterval(skyTimer);
      return;
    }
    hour = (hour + 0.12) % 24;
    const lit = hour > 18 || hour < 7 ? new Set(["living", "kitchen", "bedroom", "hallway"]) : new Set<string>();
    updateSky(sky, hour, lit);
  }, 120);

  qsa<HTMLElement>("[data-tab]", root).forEach((tab) =>
    tab.addEventListener("click", () => {
      qsa("[data-tab]", root).forEach((t) => t.classList.toggle("active", t === tab));
      qsa<HTMLElement>("[data-form]", root).forEach((f) => (f.hidden = f.dataset.form !== tab.dataset.tab));
    })
  );

  const handle = async (form: HTMLFormElement, action: () => Promise<Session>) => {
    const err = qs<HTMLElement>("[data-error]", form)!;
    const btn = qs<HTMLButtonElement>("button[type=submit]", form)!;
    err.textContent = "";
    btn.disabled = true;
    try {
      emit(await action());
    } catch (e) {
      err.textContent = e instanceof ApiError ? e.message : "Не удалось выполнить вход";
      btn.disabled = false;
    }
  };

  const loginForm = qs<HTMLFormElement>('[data-form="login"]', root)!;
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(loginForm);
    handle(loginForm, () => api.login(String(fd.get("email")), String(fd.get("password"))));
  });
  const regForm = qs<HTMLFormElement>('[data-form="register"]', root)!;
  regForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(regForm);
    handle(regForm, () => api.register(String(fd.get("full_name")), String(fd.get("email")), String(fd.get("password"))));
  });
  qsa<HTMLElement>("[data-demo]", root).forEach((b) =>
    b.addEventListener("click", async () => {
      try {
        emit(await api.demoLogin(b.dataset.demo === "admin" ? "admin" : "resident"));
      } catch (e) {
        const err = qs<HTMLElement>("[data-error]", loginForm)!;
        err.textContent = e instanceof ApiError ? e.message : "Сервер недоступен";
      }
    })
  );
}
