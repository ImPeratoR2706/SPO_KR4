import { api, ApiError } from "../api.js";
import { icon } from "../icons.js";
import { store } from "../store.js";
import type { AssistantResult } from "../types.js";
import { esc, qs } from "../utils.js";

interface Message {
  from: "user" | "bot";
  text: string;
  actions?: string[];
  errors?: string[];
  ok?: boolean;
  voice?: boolean;
}

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}

interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}

interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

type RecognitionCtor = new () => Recognition;

const VOICE_KEY = "domovoy-voice";
const FALLBACK_EXAMPLES = ["Включи свет на кухне", "Сделай теплее в спальне", "Какая влажность?", "Сколько энергии потратили сегодня?"];

let history: Message[] = [];
let owner: number | null = null;
let examples: string[] = [];

function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function voiceEnabled(): boolean {
  try {
    return localStorage.getItem(VOICE_KEY) !== "off";
  } catch {
    return true;
  }
}

function setVoiceEnabled(on: boolean): void {
  try {
    localStorage.setItem(VOICE_KEY, on ? "on" : "off");
  } catch {
    return;
  }
}

function speak(text: string): void {
  if (!("speechSynthesis" in window) || !voiceEnabled()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[«»]/g, ""));
  u.lang = "ru-RU";
  u.rate = 1.05;
  const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith("ru"));
  if (voice) u.voice = voice;
  synth.speak(u);
}

function messageHtml(m: Message): string {
  if (m.from === "user") {
    return `<div class="as-msg user">${m.voice ? `<span class="as-voice-mark">${icon("mic")}</span>` : ""}<div class="as-bubble">${esc(m.text)}</div></div>`;
  }
  const actions = (m.actions ?? []).map((a) => `<li class="ok">${icon("check")}<span>${esc(a)}</span></li>`).join("");
  const errors = (m.errors ?? []).map((a) => `<li class="err">${icon("alert")}<span>${esc(a)}</span></li>`).join("");
  const list = actions || errors ? `<ul class="as-actions">${actions}${errors}</ul>` : "";
  return `<div class="as-msg bot${m.ok === false ? " miss" : ""}"><span class="as-avatar">${icon("bot")}</span><div class="as-bubble">${esc(m.text)}${list}</div></div>`;
}

export function mountAssistant(root: HTMLElement): void {
  if (store.user && owner !== store.user.id) {
    owner = store.user.id;
    const first = store.user.full_name.split(" ")[0];
    history = [{ from: "bot", text: `Привет, ${first}! Я Домовой. Скажите или напишите, что сделать в доме — например, «включи свет на кухне» или «сколько энергии потратили сегодня».` }];
  }
  const Ctor = recognitionCtor();
  const host = document.createElement("div");
  host.className = "assistant";
  host.innerHTML = `<button class="as-fab" type="button" aria-label="Голосовой помощник" title="Голосовой помощник (Ctrl+K)">
      <span class="as-fab-ring"></span><span class="as-fab-ring r2"></span>${icon("mic")}
    </button>
    <section class="as-panel" role="dialog" aria-label="Голосовой помощник" aria-hidden="true">
      <header class="as-head">
        <div class="as-title"><span class="as-orb"><i></i><i></i><i></i><i></i><i></i></span><div><b>Домовой</b><small data-as-status>готов слушать</small></div></div>
        <div class="as-tools">
          <button class="icon-btn" type="button" data-as-voice title="Озвучивать ответы" aria-pressed="${voiceEnabled()}">${icon(voiceEnabled() ? "volume" : "volumeOff")}</button>
          <button class="icon-btn" type="button" data-as-close title="Закрыть" aria-label="Закрыть">${icon("close")}</button>
        </div>
      </header>
      <div class="as-log" data-as-log aria-live="polite"></div>
      <div class="as-chips" data-as-chips></div>
      <form class="as-input" data-as-form autocomplete="off">
        <button class="as-mic" type="button" data-as-mic ${Ctor ? "" : "disabled"} title="${Ctor ? "Нажмите и говорите" : "Распознавание речи доступно в Chrome и Edge"}" aria-label="Голосовой ввод">
          ${icon("mic")}<span class="as-eq"><i></i><i></i><i></i><i></i></span>
        </button>
        <input type="text" data-as-text maxlength="300" placeholder="${Ctor ? "Скажите или напишите команду…" : "Напишите команду…"}" aria-label="Команда">
        <button class="as-send" type="submit" aria-label="Отправить">${icon("send")}</button>
      </form>
    </section>`;
  root.appendChild(host);

  const fab = qs<HTMLButtonElement>(".as-fab", host)!;
  const panel = qs<HTMLElement>(".as-panel", host)!;
  const log = qs<HTMLElement>("[data-as-log]", host)!;
  const chips = qs<HTMLElement>("[data-as-chips]", host)!;
  const form = qs<HTMLFormElement>("[data-as-form]", host)!;
  const input = qs<HTMLInputElement>("[data-as-text]", host)!;
  const mic = qs<HTMLButtonElement>("[data-as-mic]", host)!;
  const status = qs<HTMLElement>("[data-as-status]", host)!;
  const voiceBtn = qs<HTMLButtonElement>("[data-as-voice]", host)!;
  let recognition: Recognition | null = null;
  let listening = false;
  let busy = false;
  let heard = false;

  const renderLog = () => {
    log.innerHTML = history.map(messageHtml).join("") + (busy ? `<div class="as-msg bot typing"><span class="as-avatar">${icon("bot")}</span><div class="as-bubble"><span class="as-dots"><i></i><i></i><i></i></span></div></div>` : "");
    log.scrollTop = log.scrollHeight;
  };

  const renderChips = () => {
    const list = (examples.length ? examples : FALLBACK_EXAMPLES).slice();
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    chips.innerHTML = list
      .slice(0, 6)
      .map((e) => `<button type="button" class="as-chip" data-example="${esc(e)}">${esc(e)}</button>`)
      .join("");
  };

  const setState = (state: "idle" | "listening" | "busy") => {
    host.classList.toggle("listening", state === "listening");
    host.classList.toggle("busy", state === "busy");
    status.textContent = state === "listening" ? "слушаю…" : state === "busy" ? "выполняю…" : "готов слушать";
  };

  const open = () => {
    host.classList.add("open");
    panel.setAttribute("aria-hidden", "false");
    renderLog();
    if (!examples.length) {
      api
        .assistantExamples()
        .then((list) => {
          examples = list;
          renderChips();
        })
        .catch(() => renderChips());
    } else renderChips();
    window.setTimeout(() => input.focus(), 180);
  };

  const close = () => {
    host.classList.remove("open");
    panel.setAttribute("aria-hidden", "true");
    stopListening();
  };

  const send = async (text: string, voice = false) => {
    const clean = text.trim();
    if (!clean || busy) return;
    history.push({ from: "user", text: clean, voice });
    input.value = "";
    busy = true;
    setState("busy");
    renderLog();
    let result: AssistantResult | null = null;
    try {
      result = await api.assistant(clean);
    } catch (e) {
      history.push({ from: "bot", text: e instanceof ApiError ? e.message : "Не удалось связаться с сервером.", ok: false });
    }
    busy = false;
    setState("idle");
    if (result) {
      if (result.devices?.length) store.upsert(result.devices);
      history.push({ from: "bot", text: result.reply, actions: result.actions.length > 1 ? result.actions : [], errors: result.errors ?? [], ok: result.understood });
      speak(result.reply);
      fab.classList.remove("pop");
      void fab.offsetWidth;
      fab.classList.add("pop");
    }
    if (history.length > 60) history = history.slice(-60);
    renderLog();
  };

  const stopListening = () => {
    if (recognition && listening) recognition.stop();
  };

  const startListening = () => {
    if (!Ctor || busy) return;
    if (listening) {
      stopListening();
      return;
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    recognition = new Ctor();
    recognition.lang = "ru-RU";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    heard = false;
    recognition.onstart = () => {
      listening = true;
      setState("listening");
      input.value = "";
      input.placeholder = "Говорите…";
    };
    recognition.onresult = (e) => {
      let interim = "";
      let final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) final += r[0].transcript;
        else interim += r[0].transcript;
      }
      input.value = (final || interim).trim();
      if (final) {
        heard = true;
        send(final, true);
      }
    };
    recognition.onerror = (e) => {
      const map: Record<string, string> = {
        "not-allowed": "Нет доступа к микрофону — разрешите его в настройках браузера.",
        "service-not-allowed": "Нет доступа к микрофону — разрешите его в настройках браузера.",
        "no-speech": "Ничего не услышал. Попробуйте ещё раз.",
        "audio-capture": "Микрофон не найден.",
        network: "Распознавание речи недоступно без интернета.",
      };
      if (e.error !== "aborted") {
        history.push({ from: "bot", text: map[e.error] ?? "Не удалось распознать речь.", ok: false });
        renderLog();
      }
    };
    recognition.onend = () => {
      listening = false;
      input.placeholder = "Скажите или напишите команду…";
      if (!busy) setState("idle");
      if (!heard && input.value.trim()) send(input.value, true);
    };
    try {
      recognition.start();
    } catch {
      listening = false;
      setState("idle");
    }
  };

  fab.addEventListener("click", () => (host.classList.contains("open") ? close() : open()));
  qs("[data-as-close]", host)!.addEventListener("click", close);
  mic.addEventListener("click", startListening);
  voiceBtn.addEventListener("click", () => {
    const on = !voiceEnabled();
    setVoiceEnabled(on);
    voiceBtn.setAttribute("aria-pressed", String(on));
    voiceBtn.innerHTML = icon(on ? "volume" : "volumeOff");
    if (!on && "speechSynthesis" in window) window.speechSynthesis.cancel();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    send(input.value);
  });
  chips.addEventListener("click", (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLElement>("[data-example]");
    if (chip) send(chip.dataset.example ?? "");
  });
  const onKey = (e: KeyboardEvent) => {
    if (!document.body.contains(host)) {
      document.removeEventListener("keydown", onKey);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") {
      e.preventDefault();
      if (host.classList.contains("open")) close();
      else open();
    } else if (e.key === "Escape" && host.classList.contains("open") && !qs("#modal-root .modal")) {
      close();
    }
  };
  document.addEventListener("keydown", onKey);
}
