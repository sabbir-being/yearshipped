// Share cards: 4 styles x 5 themes x 4 sizes, drawn on canvas in the visitor's
// browser. Each style lays itself out for tall, square and wide shapes rather
// than squashing one layout into all of them.

import {
  avatarCircle, BODY, DISPLAY, drawBadge, drawMark, drawStar, fit, LEVEL_ALPHA, levels, readable, rr, text, withAlpha,
  type Assets,
} from "./scenes";
import { fmt, formatDate, MONTHS, PERSONAS, WEEKDAYS, type Wrap } from "./wrap";

export type CardStyle = "summary" | "number" | "calendar" | "stack";
export type CardTheme = "ink" | "paper" | "violet" | "coral" | "ocean";
export type CardSize = "story" | "portrait" | "square" | "wide";

export const SIZES: Record<CardSize, { w: number; h: number; label: string; hint: string }> = {
  story: { w: 1080, h: 1920, label: "Story", hint: "9:16" },
  portrait: { w: 1080, h: 1350, label: "Portrait", hint: "4:5" },
  square: { w: 1080, h: 1080, label: "Square", hint: "1:1" },
  wide: { w: 1200, h: 630, label: "Wide", hint: "1.9:1" },
};

export const STYLES: { id: CardStyle; label: string }[] = [
  { id: "summary", label: "Summary" },
  { id: "number", label: "Big number" },
  { id: "calendar", label: "Calendar" },
  { id: "stack", label: "Stack" },
];

type Theme = {
  label: string;
  bg: string;
  bg2: string;
  fg: string;
  muted: string;
  faint: string;
  panel: string;
  accent: string; // hex, also the heatmap colour
  accent2: string; // hex
  light?: boolean;
};

export const THEMES: Record<CardTheme, Theme> = {
  ink: { label: "Ink", bg: "#0A0B10", bg2: "#171A2B", fg: "#F4F5F7", muted: "rgba(244,245,247,0.62)", faint: "rgba(244,245,247,0.08)", panel: "rgba(255,255,255,0.06)", accent: "#B8F25C", accent2: "#8B7BFF" },
  paper: { label: "Paper", bg: "#F6F2E9", bg2: "#E9E1CF", fg: "#15171D", muted: "rgba(21,23,29,0.6)", faint: "rgba(21,23,29,0.08)", panel: "rgba(21,23,29,0.05)", accent: "#3A8A1C", accent2: "#5B3DF5", light: true },
  violet: { label: "Violet", bg: "#130C2E", bg2: "#2C1C63", fg: "#F6F3FF", muted: "rgba(246,243,255,0.64)", faint: "rgba(246,243,255,0.09)", panel: "rgba(255,255,255,0.07)", accent: "#C4B5FD", accent2: "#FF7AD9" },
  coral: { label: "Coral", bg: "#240A0D", bg2: "#4D1519", fg: "#FFF4EF", muted: "rgba(255,244,239,0.64)", faint: "rgba(255,244,239,0.09)", panel: "rgba(255,255,255,0.07)", accent: "#FF8A65", accent2: "#FFC53D" },
  ocean: { label: "Ocean", bg: "#05182A", bg2: "#0B3553", fg: "#EFF9FF", muted: "rgba(239,249,255,0.64)", faint: "rgba(239,249,255,0.09)", panel: "rgba(255,255,255,0.07)", accent: "#5ED6F5", accent2: "#B8F25C" },
};

type Ctx = CanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };
type Kit = { ctx: Ctx; T: Theme; k: number; w: Wrap; a: Assets; size: CardSize };

const topLang = (w: Wrap) => w.languages[0];

/** Language colours, adjusted so they read on this theme's background. */
function langColor(T: Theme, hex: string) {
  const m = /^#?([\da-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (!T.light) {
    // Lift anything mid-dark toward white so it reads on every dark theme.
    if (lum >= 0.5) return hex;
    const t = 0.5;
    return `rgb(${Math.round(r + (255 - r) * t)},${Math.round(g + (255 - g) * t)},${Math.round(b + (255 - b) * t)})`;
  }
  if (lum < 0.6) return hex;
  const d = 0.45; // darken pale colours like JavaScript's yellow
  return `rgb(${Math.round(r * d)},${Math.round(g * d)},${Math.round(b * d)})`;
}
const powerDay = (w: Wrap) => WEEKDAYS[w.weekdays.indexOf(Math.max(...w.weekdays))];
const days = (n: number) => `${fmt(n)} ${n === 1 ? "day" : "days"}`;

/** Text that shrinks until it fits `max` width. */
function fitText(ctx: Ctx, s: string, x: number, y: number, max: number, size: number, o: Omit<Parameters<typeof text>[4], "size">) {
  ctx.font = `${o.weight ?? 400} ${size}px ${o.font ?? BODY}`;
  const wdt = ctx.measureText(s).width;
  const sz = wdt > max ? Math.max(12, Math.floor((size * max) / wdt)) : size;
  text(ctx, s, x, y, { ...o, size: sz });
  return sz;
}

export function drawCard(ctx: Ctx, w: Wrap, a: Assets, style: CardStyle, theme: CardTheme, size: CardSize) {
  const { w: CW, h: CH } = SIZES[size];
  const T = THEMES[theme];
  const k = { story: 1, portrait: 0.92, square: 0.86, wide: 0.72 }[size];
  const P = Math.round(Math.min(CW, CH) * (size === "wide" ? 0.075 : 0.08));
  const kit: Kit = { ctx, T, k, w, a, size };

  ctx.save();
  // Background: diagonal wash, a glow, and a faint dot grid.
  const g = ctx.createLinearGradient(0, 0, CW, CH);
  g.addColorStop(0, T.bg);
  g.addColorStop(1, T.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CW, CH);
  const glow = ctx.createRadialGradient(CW * 0.9, CH * 0.05, 0, CW * 0.9, CH * 0.05, Math.max(CW, CH) * 0.7);
  glow.addColorStop(0, withAlpha(T.accent, T.light ? 0.18 : 0.22));
  glow.addColorStop(1, withAlpha(T.accent, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CW, CH);
  ctx.fillStyle = T.faint;
  const step = Math.round(56 * Math.max(k, 0.75));
  for (let y = step; y < CH; y += step) for (let x = step; x < CW; x += step) {
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Header and footer.
  const mark = Math.round(48 * k);
  drawMark(ctx, P, P, mark, T.accent);
  text(ctx, "YEARSHIPPED", P + mark + 16 * k, P + mark * 0.7, { size: 28 * k, weight: 700, font: DISPLAY, track: 3 * k, color: T.fg });
  text(ctx, String(w.year), CW - P, P + mark * 0.7, { size: 28 * k, weight: 500, font: DISPLAY, align: "right", color: T.muted });
  text(ctx, `yearshipped.com/${w.login}`, P, CH - P + 4 * k, { size: 28 * k, weight: 500, font: DISPLAY, color: T.muted, max: CW - 2 * P });

  const box: Box = { x: P, y: P + mark + 48 * k, w: CW - 2 * P, h: CH - 2 * P - mark - 48 * k - 70 * k };
  ({ summary, number: bigNumber, calendar, stack })[style](kit, box);
  ctx.restore();
}

// ---------- pieces ----------

function identity({ ctx, T, k, w, a }: Kit, x: number, y: number, maxW: number, badge = true) {
  const r = 54 * k;
  avatarCircle(ctx, a, w, x + r, y + r, r, T.accent);
  const tx = x + 2 * r + 24 * k;
  const room = maxW - (tx - x) - (badge ? 120 * k : 0);
  fitText(ctx, w.name ?? w.login, tx, y + r - 2 * k, room, 44 * k, { weight: 700, font: DISPLAY, color: T.fg });
  text(ctx, "@" + w.login, tx, y + r + 38 * k, { size: 28 * k, color: T.muted, max: room });
  if (badge) drawBadge(ctx, w.persona, x + maxW - 52 * k, y + r, 104 * k, 1);
  return y + 2 * r;
}

function statCell({ ctx, T, k }: Kit, b: Box, label: string, value: string, color?: string) {
  rr(ctx, b.x, b.y, b.w, b.h, 26 * k);
  ctx.fillStyle = T.panel;
  ctx.fill();
  const pad = 28 * k;
  text(ctx, label, b.x + pad, b.y + pad + 22 * k, { size: 24 * k, weight: 600, color: T.muted, max: b.w - 2 * pad });
  fitText(ctx, value, b.x + pad, b.y + b.h - pad, b.w - 2 * pad, Math.min(52 * k, b.h * 0.36), { weight: 700, font: DISPLAY, color: color ?? T.fg });
}

function grid(kit: Kit, b: Box, cells: [string, string, string?][], cols: number, maxCellH: number) {
  const gap = 18 * kit.k;
  const rows = Math.ceil(cells.length / cols);
  const cw = (b.w - gap * (cols - 1)) / cols;
  const ch = Math.min(maxCellH, (b.h - gap * (rows - 1)) / rows);
  cells.forEach(([l, v, c], i) => statCell(kit, { x: b.x + (i % cols) * (cw + gap), y: b.y + Math.floor(i / cols) * (ch + gap), w: cw, h: ch }, l, v, c));
  return b.y + rows * ch + (rows - 1) * gap;
}

/** A 53-week strip, columns are weeks. */
function weekStrip({ ctx, T, w }: Kit, b: Box) {
  const lvl = levels(w.days);
  const jan1 = Date.UTC(w.year, 0, 1);
  const lead = new Date(jan1).getUTCDay();
  const total = (Date.UTC(w.year + 1, 0, 1) - jan1) / 86_400_000;
  const weeks = Math.ceil((lead + total) / 7);
  const cell = Math.min(b.w / weeks, b.h / 7);
  const gap = Math.max(1.5, cell * 0.16);
  const offset = (Date.parse(w.firstDay + "T00:00:00Z") - jan1) / 86_400_000;
  const x0 = b.x + (b.w - weeks * cell) / 2;
  for (let d = 0; d < total; d++) {
    const pos = lead + d;
    const i = d - offset;
    const c = i >= 0 && i < w.days.length ? w.days[i] : -1;
    rr(ctx, x0 + Math.floor(pos / 7) * cell, b.y + (pos % 7) * cell, cell - gap, cell - gap, Math.max(1.5, cell * 0.22));
    if (c < 0) continue;
    const L = lvl(c);
    ctx.fillStyle = L === 0 ? T.faint : withAlpha(T.accent, LEVEL_ALPHA[L]);
    ctx.fill();
  }
  return b.y + 7 * cell;
}

/** Twelve month blocks in a cols x rows grid. */
function monthBlocks({ ctx, T, k, w }: Kit, b: Box, cols: number) {
  const lvl = levels(w.days);
  const rows = Math.ceil(12 / cols);
  const gapX = 34 * k;
  const gapY = 26 * k;
  const label = 40 * k;
  const blockW = (b.w - gapX * (cols - 1)) / cols;
  const cell = Math.min(blockW / 7, (b.h - gapY * (rows - 1) - label * rows) / rows / 6);
  const realW = cell * 7;
  const totalW = realW * cols + gapX * (cols - 1);
  const x0 = b.x + (b.w - totalW) / 2;
  const start = Date.parse(w.firstDay + "T00:00:00Z");
  for (let m = 0; m < 12; m++) {
    const bx = x0 + (m % cols) * (realW + gapX);
    const by = b.y + Math.floor(m / cols) * (cell * 6 + label + gapY);
    text(ctx, MONTHS[m].slice(0, 3).toUpperCase(), bx, by + 26 * k, { size: 22 * k, weight: 600, color: T.muted, track: 2 * k });
    const first = Date.UTC(w.year, m, 1);
    const offset = new Date(first).getUTCDay();
    const dim = new Date(Date.UTC(w.year, m + 1, 0)).getUTCDate();
    for (let d = 1; d <= dim; d++) {
      const pos = offset + d - 1;
      const i = Math.round((first + (d - 1) * 86_400_000 - start) / 86_400_000);
      const c = i >= 0 && i < w.days.length ? w.days[i] : -1;
      rr(ctx, bx + (pos % 7) * cell, by + label + Math.floor(pos / 7) * cell, cell * 0.84, cell * 0.84, cell * 0.2);
      if (c < 0) {
        ctx.strokeStyle = T.faint;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        continue;
      }
      const L = lvl(c);
      ctx.fillStyle = L === 0 ? T.faint : withAlpha(T.accent, LEVEL_ALPHA[L]);
      ctx.fill();
    }
  }
  return b.y + rows * (cell * 6 + label) + (rows - 1) * gapY;
}

function langBars({ ctx, T, k, w }: Kit, b: Box, max = 5) {
  const list = w.languages.slice(0, max);
  if (!list.length) {
    text(ctx, "No public commits this year.", b.x, b.y + 40 * k, { size: 34 * k, color: T.muted });
    return b.y + 60 * k;
  }
  const row = Math.min(150 * k, b.h / list.length);
  list.forEach((l, i) => {
    const y = b.y + i * row;
    const c = langColor(T, l.color);
    ctx.beginPath();
    ctx.arc(b.x + 12 * k, y + 30 * k, 12 * k, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
    text(ctx, l.name, b.x + 36 * k, y + 42 * k, { size: 36 * k, weight: 600, color: T.fg, max: b.w * 0.6 });
    text(ctx, `${Math.round(l.share * 100)}%`, b.x + b.w, y + 42 * k, { size: 36 * k, weight: 700, font: DISPLAY, align: "right", color: T.fg });
    rr(ctx, b.x, y + 62 * k, b.w, 14 * k, 7 * k);
    ctx.fillStyle = T.faint;
    ctx.fill();
    rr(ctx, b.x, y + 62 * k, Math.max(14 * k, b.w * l.share), 14 * k, 7 * k);
    ctx.fillStyle = c;
    ctx.fill();
  });
  return b.y + list.length * row;
}

function repoList({ ctx, T, k, w }: Kit, b: Box, max = 3) {
  const list = w.repos.slice(0, max);
  if (!list.length) {
    text(ctx, "No public repositories this year.", b.x, b.y + 40 * k, { size: 34 * k, color: T.muted });
    return b.y + 60 * k;
  }
  const gap = 16 * k;
  const rowH = Math.min(160 * k, (b.h - gap * (list.length - 1)) / list.length);
  list.forEach((r, i) => {
    const y = b.y + i * (rowH + gap);
    rr(ctx, b.x, y, b.w, rowH, 24 * k);
    ctx.fillStyle = i === 0 ? withAlpha(T.accent, T.light ? 0.16 : 0.14) : T.panel;
    ctx.fill();
    const mid = y + rowH / 2;
    text(ctx, String(i + 1), b.x + 40 * k, mid + 20 * k, { size: 56 * k, weight: 700, font: DISPLAY, align: "center", color: i === 0 ? T.accent : T.muted });
    const [owner, name] = r.name.split("/");
    fitText(ctx, name, b.x + 86 * k, mid - 4 * k, b.w - 300 * k, 40 * k, { weight: 700, font: DISPLAY, color: T.fg });
    let meta = owner + (r.language ? ` · ${r.language}` : "");
    text(ctx, meta, b.x + 86 * k, mid + 34 * k, { size: 26 * k, color: T.muted, max: b.w - 330 * k });
    text(ctx, fmt(r.commits), b.x + b.w - 30 * k, mid + 4 * k, { size: 44 * k, weight: 700, font: DISPLAY, align: "right", color: T.fg });
    text(ctx, r.commits === 1 ? "commit" : "commits", b.x + b.w - 30 * k, mid + 36 * k, { size: 22 * k, align: "right", color: T.muted });
    if (r.stars > 0) {
      ctx.font = `600 22px ${BODY}`;
      meta = fmt(r.stars);
      ctx.fillStyle = T.light ? "#B7791F" : "#FFC53D";
      const sx = b.x + b.w - 150 * k - ctx.measureText(meta).width * k;
      drawStar(ctx, sx, mid + 28 * k, 10 * k);
      text(ctx, meta, sx + 16 * k, mid + 36 * k, { size: 22 * k, weight: 600, color: T.light ? "#B7791F" : "#FFC53D" });
    }
  });
  return b.y + list.length * rowH + (list.length - 1) * gap;
}

// ---------- styles ----------

function summary(kit: Kit, b: Box) {
  const { ctx, T, k, w, size } = kit;
  const lang = topLang(w);
  const cells: [string, string, string?][] = [
    ["Longest streak", days(w.longestStreak.length)],
    ["Active days", fmt(w.activeDays)],
    ["Top language", lang ? lang.name : "None", lang ? (langColor(T, lang.color)) : undefined],
    ["Biggest day", w.bestDay.date ? formatDate(w.bestDay.date) : "None"],
    ["Power day", powerDay(w)],
    ["Style", PERSONAS[w.persona].title.replace(/^The /, "")],
  ];

  if (size === "wide") {
    const left = b.w * 0.42;
    let y = identity(kit, b.x, b.y, left, false) + 70 * k;
    const sz = fitText(ctx, fmt(w.total), b.x, y + 110 * k, left, 150 * k, { weight: 700, font: DISPLAY, color: T.accent });
    text(ctx, "contributions", b.x, y + 110 * k + sz * 0.45, { size: 40 * k, weight: 700, font: DISPLAY, color: T.fg });
    grid(kit, { x: b.x + left + 40 * k, y: b.y, w: b.w - left - 40 * k, h: b.h }, cells, 3, 999);
    return;
  }

  let y = identity(kit, b.x, b.y, b.w) + 70 * k;
  const sz = fitText(ctx, fmt(w.total), b.x - 4 * k, y + 150 * k, b.w, 190 * k, { weight: 700, font: DISPLAY, color: T.accent });
  text(ctx, `contributions in ${w.year}${w.partial ? " so far" : ""}`, b.x, y + 150 * k + sz * 0.36, { size: 40 * k, weight: 700, font: DISPLAY, color: T.fg });
  y += 150 * k + sz * 0.36 + 60 * k;
  const cols = size === "story" ? 2 : 3;
  const bottom = b.y + b.h;
  const end = grid(kit, { x: b.x, y, w: b.w, h: bottom - y }, cells, cols, size === "story" ? 200 * k : 170 * k);
  // Whatever height is left goes to the year strip.
  const room = bottom - end - 50 * k;
  if (room >= 70 * k) weekStrip(kit, { x: b.x, y: end + 50 * k, w: b.w, h: Math.min(170 * k, room) });
}

function bigNumber(kit: Kit, b: Box) {
  const { ctx, T, k, w, size } = kit;
  const lang = topLang(w);
  const sub = `${days(w.longestStreak.length)} streak${lang ? `, mostly ${lang.name}` : ""}.`;
  const stripH = size === "wide" ? 96 * k : size === "story" ? 200 * k : 150 * k;
  const blockH = b.h - stripH - 60 * k;

  const lead = `In ${w.year} I shipped`;
  const numMax = size === "wide" ? 260 * k * 1.4 : size === "story" ? 360 : 300 * k;
  ctx.font = `700 ${numMax}px ${DISPLAY}`;
  const widthAt = ctx.measureText(fmt(w.total)).width;
  // Fit the width, and also the height left above the strip.
  const fixedH = 64 * k + 80 * k + 60 * k + 20 * k + (size === "story" || size === "portrait" ? 60 * k + 150 * k : 0);
  const numSize = Math.min(numMax, (numMax * b.w * 0.98) / widthAt, (blockH - fixedH) / 0.9);

  const tiles = size === "story" || size === "portrait";
  const tileH = 150 * k;
  // Vertically centre the text block above the strip.
  const contentH = 64 * k + numSize * 0.9 + 80 * k + 60 * k + (tiles ? 60 * k + tileH : 0);
  let y = b.y + Math.max(0, (blockH - contentH) / 2);
  text(ctx, lead, b.x, y + 54 * k, { size: 56 * k, weight: 500, font: DISPLAY, color: T.muted });
  y += 64 * k + numSize * 0.82;
  text(ctx, fmt(w.total), b.x - numSize * 0.02, y, { size: numSize, weight: 700, font: DISPLAY, color: T.accent });
  y += 80 * k;
  text(ctx, "contributions", b.x, y, { size: 72 * k, weight: 700, font: DISPLAY, color: T.fg });
  y += 60 * k;
  text(ctx, sub, b.x, y, { size: 38 * k, color: T.muted, max: b.w });
  if (tiles) {
    grid(kit, { x: b.x, y: y + 60 * k, w: b.w, h: tileH }, [
      ["Active days", fmt(w.activeDays)],
      ["Biggest day", w.bestDay.date ? formatDate(w.bestDay.date) : "None"],
      ["Power day", powerDay(w)],
    ], 3, tileH);
  }

  weekStrip(kit, { x: b.x, y: b.y + b.h - stripH, w: b.w, h: stripH });
}

function calendar(kit: Kit, b: Box) {
  const { ctx, T, k, w, size } = kit;
  text(ctx, `${w.year}, day by day`, b.x, b.y + 52 * k, { size: 60 * k, weight: 700, font: DISPLAY, color: T.fg });
  const statsH = 150 * k;
  const area = { x: b.x, y: b.y + 100 * k, w: b.w, h: b.h - 100 * k - statsH - 40 * k };
  if (size === "wide") weekStrip(kit, { ...area, y: area.y + 10 * k });
  else monthBlocks(kit, area, size === "story" ? 3 : 4);
  grid(
    kit,
    { x: b.x, y: b.y + b.h - statsH, w: b.w, h: statsH },
    [
      ["Contributions", fmt(w.total), T.accent],
      ["Active days", fmt(w.activeDays)],
      ["Biggest day", w.bestDay.date ? `${formatDate(w.bestDay.date)}, ${fmt(w.bestDay.count)}` : "None"],
    ],
    3,
    statsH,
  );
}

function stack(kit: Kit, b: Box) {
  const { ctx, T, k, w, size } = kit;
  const lang = topLang(w);
  if (size === "wide") {
    const half = (b.w - 50 * k) / 2;
    text(ctx, "Languages", b.x, b.y + 40 * k, { size: 40 * k, weight: 700, font: DISPLAY, color: T.fg });
    langBars(kit, { x: b.x, y: b.y + 70 * k, w: half, h: b.h - 70 * k }, 4);
    text(ctx, "Top repositories", b.x + half + 50 * k, b.y + 40 * k, { size: 40 * k, weight: 700, font: DISPLAY, color: T.fg });
    repoList(kit, { x: b.x + half + 50 * k, y: b.y + 70 * k, w: half, h: b.h - 70 * k }, 3);
    return;
  }
  text(ctx, "Mostly written in", b.x, b.y + 46 * k, { size: 44 * k, weight: 500, font: DISPLAY, color: T.muted });
  fitText(ctx, lang ? lang.name : "Nothing public", b.x, b.y + 160 * k, b.w, 120 * k, {
    weight: 700, font: DISPLAY, color: lang ? (langColor(T, lang.color)) : T.fg,
  });
  const nLang = size === "story" ? 5 : 3;
  const nRepo = size === "story" ? 3 : 2;
  let y = b.y + 220 * k;
  const repoH = nRepo * 124 * k + (nRepo - 1) * 16 * k;
  const langH = b.h - (y - b.y) - repoH - 110 * k;
  y = langBars(kit, { x: b.x, y, w: b.w, h: langH }, nLang) + 30 * k;
  text(ctx, "Top repositories", b.x, y + 40 * k, { size: 40 * k, weight: 700, font: DISPLAY, color: T.fg });
  repoList(kit, { x: b.x, y: y + 70 * k, w: b.w, h: b.y + b.h - y - 70 * k }, nRepo);
}

export function cardFileName(w: Wrap, style: CardStyle, theme: CardTheme, size: CardSize) {
  return `yearshipped-${w.login}-${w.year}-${style}-${theme}-${size}.png`;
}
