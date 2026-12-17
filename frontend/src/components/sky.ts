import { clamp, hexToRgb, mix, rgbCss } from "../utils.js";

type RGB = [number, number, number];

const KEYS: Array<[number, string, string, string]> = [
  [0, "#04061a", "#0b1238", "#1a1d4f"],
  [4.5, "#060920", "#121848", "#2a2965"],
  [6, "#2b2f6b", "#8a5a9e", "#ff9e7a"],
  [7.5, "#4a7fd1", "#8fb8ef", "#ffd6a8"],
  [12, "#2a78dc", "#5fa6f3", "#b8e1ff"],
  [16.5, "#3a7cd8", "#7ab3ef", "#ffdca8"],
  [18.8, "#3b3a8a", "#c46a8f", "#ffad6b"],
  [20.2, "#1b1e58", "#4a3477", "#b0577a"],
  [21.6, "#0a0f33", "#1b1d52", "#3b2c66"],
  [24, "#04061a", "#0b1238", "#1a1d4f"],
];

const STARS: Array<[number, number, number]> = Array.from({ length: 46 }, (_, i) => {
  const x = (i * 263 + 97) % 1200;
  const y = (i * 131 + 17) % 190;
  const r = ((i * 7) % 3) * 0.45 + 0.7;
  return [x, y, r];
});

let counter = 0;

function interpolate(hour: number): [RGB, RGB, RGB] {
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [h1, a1, b1, c1] = KEYS[i];
    const [h2, a2, b2, c2] = KEYS[i + 1];
    if (hour >= h1 && hour <= h2) {
      const t = (hour - h1) / (h2 - h1);
      return [mix(hexToRgb(a1), hexToRgb(a2), t), mix(hexToRgb(b1), hexToRgb(b2), t), mix(hexToRgb(c1), hexToRgb(c2), t)];
    }
  }
  return [hexToRgb(KEYS[0][1]), hexToRgb(KEYS[0][2]), hexToRgb(KEYS[0][3])];
}

export function daylight(hour: number): number {
  if (hour < 5 || hour > 21.5) return 0;
  if (hour < 7.5) return (hour - 5) / 2.5;
  if (hour > 18.5) return 1 - (hour - 18.5) / 3;
  return 1;
}

function arc(t: number): { x: number; y: number } {
  return { x: 70 + t * 1060, y: 285 - Math.sin(Math.PI * t) * 215 };
}

export function skySvg(): string {
  const id = ++counter;
  const stars = STARS.map(([x, y, r]) => `<circle class="sky-star" cx="${x}" cy="${y}" r="${r}"/>`).join("");
  const cloud = (cls: string, x: number, y: number, s: number) =>
    `<g class="sky-cloud ${cls}"><g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="0" rx="70" ry="20"/><ellipse cx="-30" cy="-12" rx="34" ry="22"/><ellipse cx="22" cy="-18" rx="40" ry="28"/></g></g>`;
  return `<svg viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" role="img" aria-label="Небо над домом">
  <defs>
    <linearGradient id="sky-g-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop class="sky-stop s0" offset="0"/><stop class="sky-stop s1" offset="0.6"/><stop class="sky-stop s2" offset="1"/>
    </linearGradient>
    <radialGradient id="sun-g-${id}"><stop offset="0" stop-color="#fff3c4" stop-opacity="1"/><stop offset="0.35" stop-color="#ffd36b" stop-opacity="0.55"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
    <radialGradient id="moon-g-${id}"><stop offset="0" stop-color="#dfe6ff" stop-opacity="0.55"/><stop offset="1" stop-color="#dfe6ff" stop-opacity="0"/></radialGradient>
    <mask id="moon-m-${id}"><rect x="-40" y="-40" width="80" height="80" fill="white"/><circle cx="9" cy="-6" r="18" fill="black"/></mask>
    <filter id="win-glow-${id}" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect class="sky-bg" width="1200" height="320" fill="url(#sky-g-${id})"/>
  <g class="sky-stars" fill="#ffffff">${stars}</g>
  <g class="sky-body sky-sun"><circle r="95" fill="url(#sun-g-${id})"/><circle r="30" fill="#fff1b8"/></g>
  <g class="sky-body sky-moon"><circle r="70" fill="url(#moon-g-${id})"/><circle r="22" fill="#eef1ff" mask="url(#moon-m-${id})"/></g>
  <g class="sky-clouds" fill="#ffffff">${cloud("c1", 120, 70, 1)}${cloud("c2", 520, 110, 0.75)}${cloud("c3", 860, 52, 0.6)}</g>
  <path class="sky-hill far" d="M0 250 C 180 205, 330 230, 520 220 S 860 190, 1200 230 V320 H0z"/>
  <path class="sky-hill near" d="M0 290 C 220 255, 420 280, 640 270 S 980 250, 1200 275 V320 H0z"/>
  <g class="sky-house" transform="translate(905 166)">
    <path class="sky-house-body" d="M0 64 L70 14 L140 64 V128 H0z"/>
    <path class="sky-house-body" d="M140 82 H226 V128 H140z"/>
    <path class="sky-house-roof" d="M-8 66 L70 8 L148 66" fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <rect class="sky-house-body" x="102" y="20" width="16" height="30"/>
    <rect class="sky-window" data-room="bedroom" x="20" y="56" width="34" height="24" rx="3" filter="url(#win-glow-${id})"/>
    <rect class="sky-window" data-room="office" x="86" y="56" width="34" height="24" rx="3" filter="url(#win-glow-${id})"/>
    <rect class="sky-window" data-room="living" x="14" y="94" width="58" height="26" rx="3" filter="url(#win-glow-${id})"/>
    <rect class="sky-window" data-room="hallway" x="90" y="92" width="20" height="36" rx="2" filter="url(#win-glow-${id})"/>
    <rect class="sky-window" data-room="kitchen" x="156" y="94" width="34" height="22" rx="3" filter="url(#win-glow-${id})"/>
    <rect class="sky-window" data-room="bathroom" x="202" y="94" width="14" height="14" rx="2" filter="url(#win-glow-${id})"/>
  </g>
</svg>`;
}

export function updateSky(root: ParentNode, hour: number, litRooms: Set<string>): void {
  const svg = root.querySelector("svg");
  if (!svg) return;
  const [top, middle, bottom] = interpolate(clamp(hour, 0, 24));
  const stops = svg.querySelectorAll<SVGStopElement>(".sky-stop");
  if (stops.length === 3) {
    stops[0].style.stopColor = rgbCss(top);
    stops[1].style.stopColor = rgbCss(middle);
    stops[2].style.stopColor = rgbCss(bottom);
  }
  const light = daylight(hour);
  const stars = svg.querySelector<SVGGElement>(".sky-stars");
  if (stars) stars.style.opacity = String(clamp(1 - light * 1.6, 0, 1));
  const sun = svg.querySelector<SVGGElement>(".sky-sun");
  const moon = svg.querySelector<SVGGElement>(".sky-moon");
  if (sun) {
    const t = (hour - 6) / 14;
    const p = arc(clamp(t, -0.05, 1.05));
    sun.setAttribute("transform", `translate(${p.x} ${p.y})`);
    sun.style.opacity = t < -0.02 || t > 1.02 ? "0" : String(clamp(Math.min(t, 1 - t) * 8 + 0.15, 0, 1));
  }
  if (moon) {
    const t = ((hour - 19.5 + 24) % 24) / 11;
    const p = arc(clamp(t, -0.05, 1.05));
    moon.setAttribute("transform", `translate(${p.x} ${p.y})`);
    moon.style.opacity = t > 1.02 ? "0" : String(clamp(Math.min(t, 1 - t) * 8, 0, 1) * clamp(1 - light, 0.15, 1));
  }
  const clouds = svg.querySelector<SVGGElement>(".sky-clouds");
  if (clouds) {
    clouds.style.opacity = String(0.18 + light * 0.55);
    clouds.setAttribute("fill", rgbCss(mix([120, 130, 190], [255, 255, 255], light)));
  }
  const far = svg.querySelector<SVGPathElement>(".sky-hill.far");
  const near = svg.querySelector<SVGPathElement>(".sky-hill.near");
  if (far) far.setAttribute("fill", rgbCss(mix([22, 26, 64], [88, 150, 120], light)));
  if (near) near.setAttribute("fill", rgbCss(mix([12, 15, 40], [58, 120, 92], light)));
  svg.querySelectorAll<SVGElement>(".sky-house-body").forEach((el) => el.setAttribute("fill", rgbCss(mix([14, 16, 38], [236, 240, 250], light))));
  svg.querySelectorAll<SVGElement>(".sky-house-roof").forEach((el) => el.setAttribute("stroke", rgbCss(mix([30, 34, 72], [196, 92, 74], light))));
  svg.querySelectorAll<SVGRectElement>(".sky-window").forEach((win) => {
    const lit = litRooms.has(win.dataset.room || "");
    win.setAttribute("fill", lit ? "#ffd27a" : rgbCss(mix([28, 33, 70], [150, 190, 225], light)));
    win.style.filter = lit ? "" : "none";
  });
}
