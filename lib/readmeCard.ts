import { BADGES } from "./badges";
import { fmt, PERSONAS, type Wrap } from "./wrap";

// The live card people put in their GitHub profile README:
//   https://yearshipped.com/card/<login>.svg[?theme=light][&y=2025]
// GitHub shows README images through its camo proxy inside <img>, so the SVG
// must be self-contained: no web fonts, no external images, no scripts.
// System fonts only. The only animation is a grid shimmer that never hides
// anything: renderers that snapshot the first frame still get a full card.

export type CardTheme = "dark" | "light";

export const CARD_W = 495;
export const CARD_H = 215;

const FONT = "'Segoe UI', Ubuntu, 'Helvetica Neue', Helvetica, Arial, sans-serif";

const PALETTE = {
  dark: {
    bg: "#0A0B10",
    border: "rgba(255,255,255,0.14)",
    text: "#F4F5F7",
    muted: "#8B909A",
    accent: "#B8F25C",
    markInk: "#0A0B10",
    cell: (a: number) => `rgba(184,242,92,${a})`,
    empty: "rgba(255,255,255,0.07)",
  },
  light: {
    bg: "#FFFFFF",
    border: "#D0D7DE",
    text: "#1F2328",
    muted: "#59636E",
    accent: "#3F7A0A",
    markInk: "#FFFFFF",
    cell: (a: number) => `rgba(63,122,10,${a})`,
    empty: "#EBEEF1",
  },
};

export function parseTheme(raw: string | null): CardTheme {
  return raw === "light" ? "light" : "dark";
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function frame(theme: CardTheme, inner: string, label: string) {
  const p = PALETTE[theme];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<style>
text{font-family:${FONT}}
.cell{animation:in .5s ease-out backwards}
@keyframes in{from{opacity:.3}}
@media (prefers-reduced-motion:reduce){.cell{animation:none}}
</style>
<rect x="0.5" y="0.5" width="${CARD_W - 1}" height="${CARD_H - 1}" rx="14" fill="${p.bg}" stroke="${p.border}"/>
${header(theme)}
${inner}
</svg>`;
}

function header(theme: CardTheme) {
  const p = PALETTE[theme];
  return `<g transform="translate(24 20)">
<rect width="20" height="20" rx="5" fill="${p.accent}"/>
<path d="M5.3 14.4V11.9M10 14.4V8.7M14.7 14.4V5.6" stroke="${p.markInk}" stroke-width="2.5" stroke-linecap="round"/>
<text x="28" y="14.5" font-size="12" font-weight="700" letter-spacing="2" fill="${p.text}">YEARSHIPPED</text>
</g>`;
}

/** Same quartile shading as the share image, so cards and images agree. */
function grid(w: Wrap, theme: CardTheme, x: number, y: number, width: number) {
  const p = PALETTE[theme];
  const nz = w.days.filter((d) => d > 0).sort((a, b) => a - b);
  const q = (f: number) => nz[Math.min(nz.length - 1, Math.floor(nz.length * f))] ?? 1;
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  const alpha = (c: number) => (c <= q1 ? 0.3 : c <= q2 ? 0.5 : c <= q3 ? 0.75 : 1);
  const lead = new Date(Date.parse(w.firstDay + "T00:00:00Z")).getUTCDay();
  const cols = Math.ceil((lead + w.days.length) / 7);
  const gap = 1.6;
  const cell = (width - gap * (Math.max(53, cols) - 1)) / Math.max(53, cols);
  // One group per week column: the fade runs left to right, and each cell
  // only carries its row and colour.
  const size = cell.toFixed(1);
  const weeks: string[] = [];
  for (let i = 0; i < w.days.length; i++) {
    const k = lead + i;
    const c = Math.floor(k / 7);
    const r = k % 7;
    const v = w.days[i];
    const fill = v > 0 ? p.cell(alpha(v)) : p.empty;
    weeks[c] = (weeks[c] ?? "") + `<rect y="${(r * (cell + gap)).toFixed(1)}" width="${size}" height="${size}" rx="1.4" fill="${fill}"/>`;
  }
  const out = weeks
    .map(
      (rects, c) =>
        `<g class="cell" style="animation-delay:${(0.25 + c * 0.012).toFixed(2)}s" transform="translate(${(x + c * (cell + gap)).toFixed(1)} ${y})">${rects}</g>`,
    )
    .join("");
  return out;
}

export function renderCard(w: Wrap, theme: CardTheme) {
  const p = PALETTE[theme];
  const lang = w.languages[0]?.name ?? "None";
  const persona = PERSONAS[w.persona].title;
  const personaColor = theme === "dark" ? BADGES[w.persona].from : p.text;
  const yearLabel = `${w.year}${w.partial ? " so far" : " in code"}`;
  const stats: [string, string][] = [
    ["Longest streak", `${fmt(w.longestStreak.length)} ${w.longestStreak.length === 1 ? "day" : "days"}`],
    ["Active days", fmt(w.activeDays)],
    ["Top language", lang.length > 16 ? lang.slice(0, 15) + "…" : lang],
  ];
  const statRows = stats
    .map(
      ([k, v], i) =>
        `<text x="279" y="${70 + i * 24}" font-size="12.5" fill="${p.muted}">${esc(k)}</text><text x="471" y="${70 + i * 24}" font-size="13.5" font-weight="700" fill="${p.text}" text-anchor="end">${esc(v)}</text>`,
    )
    .join("");
  const total = fmt(w.total);
  const inner = `<text x="471" y="34.5" font-size="12.5" fill="${p.muted}" text-anchor="end">${esc(`@${w.login}, ${yearLabel}`)}</text>
<g>
<text x="24" y="90" font-size="${total.length > 6 ? 38 : 44}" font-weight="700" fill="${p.accent}">${total}</text>
<text x="24" y="112" font-size="13" fill="${p.muted}">contributions</text>
<text x="24" y="134" font-size="13" font-weight="700" fill="${personaColor}">${esc(persona)}</text>
</g>
<g>${statRows}</g>
${grid(w, theme, 24, 148, CARD_W - 48)}`;
  return frame(theme, inner, `${w.login}'s ${yearLabel} on YearShipped: ${total} contributions`);
}

export function renderMessage(theme: CardTheme, title: string, line: string) {
  const p = PALETTE[theme];
  const inner = `<text x="24" y="98" font-size="20" font-weight="700" fill="${p.text}">${esc(title)}</text>
<text x="24" y="124" font-size="13" fill="${p.muted}">${esc(line)}</text>
<text x="24" y="190" font-size="12" fill="${p.muted}">yearshipped.com</text>`;
  return frame(theme, inner, title);
}
