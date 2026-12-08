// Canvas renderer for the story cards. Every scene draws into a 1080x1920
// logical space at progress t (0..1). The story player, the story image and
// the video all call these same functions.

import { BADGES, HEX, MARK } from "./badges";
import { fmt, formatDate, MONTHS, PERSONAS, WEEKDAYS, dayIndexToDate, type Wrap } from "./wrap";

export const W = 1080;
export const H = 1920;
export const DISPLAY = '"Space Grotesk", system-ui, sans-serif';
export const BODY = 'Inter, system-ui, sans-serif';
export const FONT_LOADS = [`500 40px ${DISPLAY}`, `700 40px ${DISPLAY}`, `400 40px ${BODY}`, `600 40px ${BODY}`];

const INK = "#F4F5F7";
const MUTED = "rgba(244,245,247,0.62)";
const FAINT = "rgba(244,245,247,0.08)";

export type Assets = { avatar: CanvasImageSource | null };
type Ctx = CanvasRenderingContext2D;

export type Scene = {
  id: string;
  label: string; // for screen readers
  bg: string;
  accent: string;
  draw: (ctx: Ctx, t: number, w: Wrap, a: Assets) => void;
};

// ---------- math ----------
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
/** Eased progress of the window [a, b] within t. */
const seg = (t: number, a: number, b: number) => easeOut((t - a) / (b - a));

// ---------- drawing helpers ----------
export type TextOpts = {
  size: number;
  weight?: 400 | 500 | 600 | 700;
  font?: string;
  color?: string;
  align?: CanvasTextAlign;
  alpha?: number;
  max?: number;
  track?: number;
};

export function text(ctx: Ctx, s: string, x: number, y: number, o: TextOpts) {
  ctx.save();
  ctx.globalAlpha *= o.alpha ?? 1;
  ctx.font = `${o.weight ?? 400} ${o.size}px ${o.font ?? BODY}`;
  ctx.fillStyle = o.color ?? INK;
  ctx.textAlign = o.align ?? "left";
  ctx.textBaseline = "alphabetic";
  if (o.track) (ctx as Ctx & { letterSpacing: string }).letterSpacing = `${o.track}px`;
  ctx.fillText(o.max ? fit(ctx, s, o.max) : s, x, y);
  ctx.restore();
}

export function fit(ctx: Ctx, s: string, max: number) {
  if (ctx.measureText(s).width <= max) return s;
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(s.slice(0, mid) + "…").width <= max) lo = mid;
    else hi = mid - 1;
  }
  return s.slice(0, lo) + "…";
}

export function wrapLines(ctx: Ctx, s: string, max: number, font: string) {
  ctx.save();
  ctx.font = font;
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const next = cur ? cur + " " + word : word;
    if (ctx.measureText(next).width > max && cur) {
      lines.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  ctx.restore();
  return lines;
}

/** Slide-up + fade entrance. */
function enter(ctx: Ctx, p: number, draw: () => void, dy = 40) {
  if (p <= 0) return;
  ctx.save();
  ctx.globalAlpha *= p;
  ctx.translate(0, (1 - p) * dy);
  draw();
  ctx.restore();
}

export function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, Math.max(0, h), Math.min(r, Math.max(0, h) / 2, w / 2));
}

export function readable(hex: string) {
  // Some language colors are near-black; lift them so they read on dark.
  const m = /^#?([\da-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum < 0.35) {
    const k = 0.45;
    r = Math.round(r + (255 - r) * k);
    g = Math.round(g + (255 - g) * k);
    b = Math.round(b + (255 - b) * k);
  }
  return `rgb(${r},${g},${b})`;
}

export function withAlpha(hex: string, a: number) {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ---------- shared frame ----------
export function backdrop(ctx: Ctx, s: Scene, t: number, seed: number) {
  ctx.fillStyle = s.bg;
  ctx.fillRect(0, 0, W, H);

  // Two soft glows that drift slowly.
  const drift = Math.sin(t * Math.PI) * 40;
  const g1 = ctx.createRadialGradient(W * 0.85, 260 + drift, 0, W * 0.85, 260 + drift, 900);
  g1.addColorStop(0, withAlpha(s.accent, 0.32));
  g1.addColorStop(1, withAlpha(s.accent, 0));
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);
  const g2 = ctx.createRadialGradient(W * 0.1, H - 200 - drift, 0, W * 0.1, H - 200 - drift, 800);
  g2.addColorStop(0, withAlpha(s.accent, 0.16));
  g2.addColorStop(1, withAlpha(s.accent, 0));
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Dot grid.
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  for (let y = 60; y < H; y += 60) {
    for (let x = 60 + ((y / 60 + seed) % 2) * 30; x < W; x += 60) {
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Concentric rings, top right.
  ctx.strokeStyle = withAlpha(s.accent, 0.14);
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(W + 40, -40, 220 + i * 110 + t * 30, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawMark(ctx: Ctx, x: number, y: number, size: number, color = "#B8F25C") {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 64, size / 64);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(MARK.box));
  ctx.strokeStyle = "#0A0B10";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  for (const d of MARK.bars) ctx.stroke(new Path2D(d));
  ctx.restore();
}

function chrome(ctx: Ctx, w: Wrap) {
  drawMark(ctx, 90, 120, 52);
  text(ctx, "YEARSHIPPED", 162, 158, { size: 30, weight: 700, font: DISPLAY, track: 3 });
  text(ctx, String(w.year), W - 90, 158, { size: 30, weight: 500, font: DISPLAY, align: "right", color: MUTED });
  text(ctx, "@" + w.login, 90, H - 110, { size: 32, weight: 500, font: DISPLAY, color: MUTED, max: 600 });
  text(ctx, "yearshipped.com", W - 90, H - 110, { size: 32, weight: 500, font: DISPLAY, color: MUTED, align: "right" });
}

export function avatarCircle(ctx: Ctx, a: Assets, w: Wrap, cx: number, cy: number, r: number, accent: string) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = withAlpha(accent, 0.25);
  ctx.fill();
  ctx.clip();
  if (a.avatar) {
    ctx.drawImage(a.avatar, cx - r, cy - r, r * 2, r * 2);
  } else {
    text(ctx, (w.name ?? w.login).slice(0, 1).toUpperCase(), cx, cy + r * 0.36, {
      size: r, weight: 700, font: DISPLAY, align: "center",
    });
  }
  ctx.restore();
}

export function drawBadge(ctx: Ctx, id: Wrap["persona"], cx: number, cy: number, size: number, p = 1) {
  const b = BADGES[id];
  ctx.save();
  ctx.translate(cx, cy);
  const s = (size / 200) * (0.6 + 0.4 * p);
  ctx.scale(s, s);
  ctx.rotate((1 - p) * -0.5);
  ctx.translate(-100, -100);
  ctx.globalAlpha *= p;
  const g = ctx.createLinearGradient(0, 0, 200, 200);
  g.addColorStop(0, b.from);
  g.addColorStop(1, b.to);
  const hex = new Path2D(HEX);
  ctx.shadowColor = withAlpha(b.from, 0.55);
  ctx.shadowBlur = 60;
  ctx.fillStyle = g;
  ctx.fill(hex);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = b.from;
  ctx.lineWidth = 6;
  ctx.lineJoin = "round";
  ctx.stroke(hex);
  ctx.strokeStyle = "#fff";
  ctx.fillStyle = "#fff";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  for (const d of b.strokes) ctx.stroke(new Path2D(d));
  ctx.lineWidth = 4;
  for (const d of b.fills ?? []) {
    const p2 = new Path2D(d);
    ctx.fill(p2);
    ctx.stroke(p2);
  }
  ctx.restore();
}

function firstName(w: Wrap) {
  return (w.name?.split(/\s+/)[0] || w.login).slice(0, 22);
}

// ---------- heatmap levels ----------
export function levels(days: number[]) {
  const nz = days.filter((d) => d > 0).sort((a, b) => a - b);
  const q = (p: number) => nz[Math.min(nz.length - 1, Math.floor(nz.length * p))] ?? 1;
  const q1 = q(0.25);
  const q2 = q(0.5);
  const q3 = q(0.75);
  return (c: number) => (c <= 0 ? 0 : c <= q1 ? 1 : c <= q2 ? 2 : c <= q3 ? 3 : 4);
}
export const LEVEL_ALPHA = [0, 0.3, 0.5, 0.75, 1];

// ---------- scenes ----------

const intro: Scene = {
  id: "intro",
  label: "Intro",
  bg: "#120F2B",
  accent: "#8B7BFF",
  draw(ctx, t, w, a) {
    const pAv = seg(t, 0, 0.25);
    enter(ctx, pAv, () => avatarCircle(ctx, a, w, W / 2, 640, 190, this.accent), 60);
    // Ring that sweeps around the avatar.
    const ring = seg(t, 0.08, 0.5);
    ctx.save();
    ctx.strokeStyle = this.accent;
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(W / 2, 640, 222, -Math.PI / 2, -Math.PI / 2 + ring * Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    enter(ctx, seg(t, 0.15, 0.4), () =>
      text(ctx, `Hey ${firstName(w)},`, W / 2, 1000, { size: 64, weight: 500, font: DISPLAY, align: "center", color: MUTED, max: 900 }),
    );
    enter(ctx, seg(t, 0.22, 0.5), () => {
      text(ctx, "here's what you", W / 2, 1150, { size: 112, weight: 700, font: DISPLAY, align: "center" });
      text(ctx, `shipped in ${w.year}.`, W / 2, 1275, { size: 112, weight: 700, font: DISPLAY, align: "center", color: this.accent });
    });
    if (w.partial) {
      enter(ctx, seg(t, 0.4, 0.6), () => {
        const label = `So far, up to ${formatDate(dayIndexToDate(w, w.days.length - 1))}`;
        ctx.font = `500 34px ${DISPLAY}`;
        const tw = ctx.measureText(label).width + 64;
        rr(ctx, W / 2 - tw / 2, 1360, tw, 72, 36);
        ctx.fillStyle = FAINT;
        ctx.fill();
        text(ctx, label, W / 2, 1408, { size: 34, weight: 500, font: DISPLAY, align: "center", color: MUTED });
      });
    }
  },
};

const total: Scene = {
  id: "total",
  label: "Total contributions",
  bg: "#0C2014",
  accent: "#B8F25C",
  draw(ctx, t, w) {
    enter(ctx, seg(t, 0, 0.2), () => text(ctx, "You made", 90, 520, { size: 60, weight: 500, font: DISPLAY, color: MUTED }));
    const n = Math.round(w.total * seg(t, 0.05, 0.55));
    enter(ctx, seg(t, 0.05, 0.25), () => {
      text(ctx, fmt(n), 82, 790, { size: w.total >= 10000 ? 220 : 270, weight: 700, font: DISPLAY, color: this.accent });
      text(ctx, "contributions", 90, 900, { size: 72, weight: 700, font: DISPLAY });
    });

    const rows = [
      ["Commits", w.commits],
      ["Pull requests", w.pullRequests],
      ["Code reviews", w.reviews],
      ["Issues", w.issues],
    ] as const;
    const max = Math.max(1, ...rows.map((r) => r[1]));
    rows.forEach(([label, val], i) => {
      const p = seg(t, 0.35 + i * 0.07, 0.6 + i * 0.07);
      const y = 1110 + i * 150;
      enter(ctx, p, () => {
        text(ctx, label, 90, y, { size: 44, weight: 600 });
        text(ctx, fmt(val), W - 90, y, { size: 44, weight: 700, font: DISPLAY, align: "right", color: this.accent });
        rr(ctx, 90, y + 30, W - 180, 18, 9);
        ctx.fillStyle = FAINT;
        ctx.fill();
        rr(ctx, 90, y + 30, Math.max(18, ((W - 180) * val * p) / max), 18, 9);
        ctx.fillStyle = this.accent;
        ctx.fill();
      }, 24);
    });
    if (w.privateCount > 0) {
      enter(ctx, seg(t, 0.7, 0.85), () =>
        text(ctx, `Plus ${fmt(w.privateCount)} in private repos. Counted, never shown.`, 90, 1720, { size: 34, color: MUTED, max: W - 180 }),
      );
    }
  },
};

const calendar: Scene = {
  id: "calendar",
  label: "Year calendar",
  bg: "#0A1828",
  accent: "#4CC9F0",
  draw(ctx, t, w) {
    enter(ctx, seg(t, 0, 0.2), () => {
      text(ctx, "Your year,", 90, 330, { size: 76, weight: 700, font: DISPLAY });
      text(ctx, "day by day", 90, 415, { size: 76, weight: 700, font: DISPLAY, color: this.accent });
    });
    const lvl = levels(w.days);
    const start = Date.parse(w.firstDay + "T00:00:00Z");
    const cell = 34;
    const gap = 5;
    const blockW = 7 * cell - gap;
    const colGap = (W - 180 - blockW * 3) / 2;
    const top = 500;
    const rowH = 6 * cell + 58 + 30;

    // Index days by month for drawing.
    const byMonth: { i: number; d: Date }[][] = Array.from({ length: 12 }, () => []);
    w.days.forEach((_, i) => {
      const d = new Date(start + i * 86_400_000);
      byMonth[d.getUTCMonth()].push({ i, d });
    });
    let bestPos: { x: number; y: number } | null = null;

    for (let m = 0; m < 12; m++) {
      const bx = 90 + (m % 3) * (blockW + colGap);
      const by = top + Math.floor(m / 3) * rowH;
      const pm = seg(t, 0.08 + m * 0.03, 0.3 + m * 0.03);
      text(ctx, MONTHS[m].slice(0, 3).toUpperCase(), bx, by + 34, { size: 30, weight: 600, color: MUTED, track: 2, alpha: Math.max(0.35, pm) });
      const first = new Date(Date.UTC(w.year, m, 1));
      const offset = first.getUTCDay();
      const daysInMonth = new Date(Date.UTC(w.year, m + 1, 0)).getUTCDate();
      const have = new Map(byMonth[m].map((x) => [x.d.getUTCDate(), x.i]));
      for (let day = 1; day <= daysInMonth; day++) {
        const pos = offset + day - 1;
        const x = bx + (pos % 7) * cell;
        const y = by + 54 + Math.floor(pos / 7) * cell;
        const idx = have.get(day);
        const c = idx === undefined ? -1 : w.days[idx];
        rr(ctx, x, y, cell - gap, cell - gap, 7);
        if (c < 0) {
          ctx.strokeStyle = "rgba(255,255,255,0.06)";
          ctx.lineWidth = 2;
          ctx.stroke();
          continue;
        }
        const L = lvl(c);
        ctx.fillStyle = L === 0 ? "rgba(255,255,255,0.07)" : withAlpha(this.accent, LEVEL_ALPHA[L] * pm + 0.07 * (1 - pm));
        ctx.fill();
        if (idx !== undefined && w.bestDay.date && dayIndexToDate(w, idx) === w.bestDay.date) bestPos = { x, y };
      }
    }

    if (bestPos && w.bestDay.count > 0) {
      const p = seg(t, 0.55, 0.75);
      const pulse = 1 + 0.15 * Math.sin(t * Math.PI * 8);
      ctx.save();
      ctx.globalAlpha = p;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(bestPos.x + (cell - gap) / 2, bestPos.y + (cell - gap) / 2, 30 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      enter(ctx, p, () => {
        rr(ctx, 90, 1610, W - 180, 150, 32);
        ctx.fillStyle = withAlpha(this.accent, 0.14);
        ctx.fill();
        text(ctx, "Biggest day", 130, 1672, { size: 34, weight: 600, color: MUTED });
        text(ctx, formatDate(w.bestDay.date, true), 130, 1730, { size: 48, weight: 700, font: DISPLAY });
        text(ctx, `${fmt(w.bestDay.count)} contributions`, W - 130, 1730, { size: 48, weight: 700, font: DISPLAY, align: "right", color: this.accent });
      });
    }
  },
};

const streak: Scene = {
  id: "streak",
  label: "Longest streak",
  bg: "#24090F",
  accent: "#FF6B4A",
  draw(ctx, t, w) {
    const s = w.longestStreak;
    enter(ctx, seg(t, 0, 0.2), () => text(ctx, "Your longest streak", 90, 470, { size: 60, weight: 500, font: DISPLAY, color: MUTED }));
    const n = Math.round(s.length * seg(t, 0.05, 0.45));
    enter(ctx, seg(t, 0.05, 0.25), () => {
      ctx.font = `700 300px ${DISPLAY}`;
      const nw = ctx.measureText(String(n)).width;
      text(ctx, String(n), 82, 760, { size: 300, weight: 700, font: DISPLAY, color: this.accent });
      text(ctx, s.length === 1 ? "day" : "days", 82 + nw + 30, 760, { size: 90, weight: 700, font: DISPLAY });
    });
    if (s.start && s.end) {
      enter(ctx, seg(t, 0.25, 0.45), () =>
        text(ctx, `${formatDate(s.start)} to ${formatDate(s.end)}`, 90, 850, { size: 48, weight: 500, font: DISPLAY, color: MUTED }),
      );
    }

    // Ring: active days out of the days so far.
    const cx = W / 2;
    const cy = 1280;
    const R = 260;
    const share = w.days.length ? w.activeDays / w.days.length : 0;
    const p = seg(t, 0.35, 0.8);
    ctx.save();
    ctx.lineWidth = 46;
    ctx.lineCap = "round";
    ctx.strokeStyle = FAINT;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    if (share > 0) {
      const g = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      g.addColorStop(0, "#FFB547");
      g.addColorStop(1, this.accent);
      ctx.strokeStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.max(0.02, share * p) * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    enter(ctx, seg(t, 0.4, 0.6), () => {
      text(ctx, fmt(Math.round(w.activeDays * p)), cx, cy + 20, { size: 140, weight: 700, font: DISPLAY, align: "center" });
      text(ctx, "active days", cx, cy + 90, { size: 44, weight: 500, font: DISPLAY, align: "center", color: MUTED });
    });
    enter(ctx, seg(t, 0.6, 0.8), () =>
      text(ctx, `You showed up on ${Math.round(share * 100)}% of the days${w.partial ? " so far" : ""}.`, cx, 1680, {
        size: 42, align: "center", color: MUTED, max: W - 180,
      }),
    );
  },
};

const rhythm: Scene = {
  id: "rhythm",
  label: "Weekly rhythm",
  bg: "#1F1606",
  accent: "#FFC53D",
  draw(ctx, t, w) {
    const top = w.weekdays.indexOf(Math.max(...w.weekdays));
    const topMonth = w.months.indexOf(Math.max(...w.months));
    enter(ctx, seg(t, 0, 0.2), () => text(ctx, "Your power day", 90, 380, { size: 60, weight: 500, font: DISPLAY, color: MUTED }));
    enter(ctx, seg(t, 0.05, 0.25), () => text(ctx, WEEKDAYS[top], 82, 540, { size: 150, weight: 700, font: DISPLAY, color: this.accent }));

    const max = Math.max(1, ...w.weekdays);
    const bw = 104;
    const g = (W - 180 - bw * 7) / 6;
    const base = 1180;
    const hMax = 480;
    w.weekdays.forEach((v, i) => {
      const p = seg(t, 0.2 + i * 0.04, 0.55 + i * 0.04);
      const h = Math.max(14, (hMax * v * p) / max);
      const x = 90 + i * (bw + g);
      rr(ctx, x, base - hMax, bw, hMax, 22);
      ctx.fillStyle = "rgba(255,255,255,0.04)";
      ctx.fill();
      rr(ctx, x, base - h, bw, h, 22);
      ctx.fillStyle = i === top ? this.accent : withAlpha(this.accent, 0.35);
      ctx.fill();
      text(ctx, WEEKDAYS[i].slice(0, 3), x + bw / 2, base + 60, { size: 34, weight: 600, align: "center", color: i === top ? INK : MUTED });
    });

    enter(ctx, seg(t, 0.5, 0.7), () => {
      text(ctx, "Busiest month", 90, 1410, { size: 48, weight: 500, font: DISPLAY, color: MUTED });
      text(ctx, MONTHS[topMonth], 82, 1530, { size: 110, weight: 700, font: DISPLAY });
      const mm = Math.max(1, ...w.months);
      const mw = 56;
      const mg = (W - 180 - mw * 12) / 11;
      w.months.forEach((v, i) => {
        const h = Math.max(8, (130 * v) / mm);
        rr(ctx, 90 + i * (mw + mg), 1720 - h, mw, h, 10);
        ctx.fillStyle = i === topMonth ? this.accent : "rgba(255,255,255,0.16)";
        ctx.fill();
      });
    });
    if (w.weekendShare >= 0.3) {
      enter(ctx, seg(t, 0.7, 0.85), () =>
        text(ctx, `${Math.round(w.weekendShare * 100)}% on weekends`, W - 90, 1410, { size: 40, weight: 600, align: "right", color: this.accent }),
      );
    }
  },
};

const languages: Scene = {
  id: "languages",
  label: "Top languages",
  bg: "#0D0F21",
  accent: "#A78BFA",
  draw(ctx, t, w) {
    const top = w.languages[0];
    const topColor = readable(top.color);
    enter(ctx, seg(t, 0, 0.2), () => text(ctx, "You mostly wrote", 90, 380, { size: 60, weight: 500, font: DISPLAY, color: MUTED }));
    enter(ctx, seg(t, 0.05, 0.25), () => text(ctx, top.name, 82, 545, { size: top.name.length > 10 ? 110 : 150, weight: 700, font: DISPLAY, color: topColor, max: W - 170 }));
    w.languages.forEach((l, i) => {
      const p = seg(t, 0.25 + i * 0.06, 0.6 + i * 0.06);
      const y = Math.max(760, 1230 - w.languages.length * 90) + i * 170;
      const c = readable(l.color);
      enter(ctx, p, () => {
        ctx.beginPath();
        ctx.arc(108, y - 16, 18, 0, Math.PI * 2);
        ctx.fillStyle = c;
        ctx.fill();
        text(ctx, l.name, 146, y, { size: 48, weight: 600, max: 640 });
        text(ctx, `${Math.round(l.share * 100)}%`, W - 90, y, { size: 48, weight: 700, font: DISPLAY, align: "right" });
        rr(ctx, 90, y + 34, W - 180, 22, 11);
        ctx.fillStyle = FAINT;
        ctx.fill();
        rr(ctx, 90, y + 34, Math.max(22, (W - 180) * l.share * p), 22, 11);
        ctx.fillStyle = c;
        ctx.fill();
      }, 24);
    });
  },
};

export function drawStar(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

const repos: Scene = {
  id: "repos",
  label: "Top repositories",
  bg: "#0E1217",
  accent: "#E8EDF2",
  draw(ctx, t, w) {
    enter(ctx, seg(t, 0, 0.2), () => {
      text(ctx, "Where you", 90, 340, { size: 76, weight: 700, font: DISPLAY });
      text(ctx, "shipped the most", 90, 425, { size: 76, weight: 700, font: DISPLAY, color: "#7DD3FC" });
    });
    const max = Math.max(1, ...w.repos.map((r) => r.commits));
    w.repos.forEach((r, i) => {
      const p = seg(t, 0.15 + i * 0.08, 0.45 + i * 0.08);
      const y = Math.max(540, 1150 - w.repos.length * 120) + i * 240;
      enter(ctx, p, () => {
        rr(ctx, 90, y, W - 180, 210, 36);
        ctx.fillStyle = i === 0 ? "rgba(125,211,252,0.14)" : "rgba(255,255,255,0.06)";
        ctx.fill();
        text(ctx, String(i + 1), 150, y + 132, { size: 80, weight: 700, font: DISPLAY, color: i === 0 ? "#7DD3FC" : "rgba(244,245,247,0.35)", align: "center" });
        const [owner, name] = r.name.split("/");
        text(ctx, name, 230, y + 84, { size: 50, weight: 700, font: DISPLAY, max: 540 });

        // Meta line: owner, language, stars, laid out left to right.
        let x = 230;
        const my = y + 136;
        ctx.font = `400 32px ${BODY}`;
        const ownerText = fit(ctx, owner, 220);
        text(ctx, ownerText, x, my, { size: 32, color: MUTED });
        x += ctx.measureText(ownerText).width + 30;
        if (r.language) {
          ctx.beginPath();
          ctx.arc(x + 10, my - 11, 10, 0, Math.PI * 2);
          ctx.fillStyle = readable(r.languageColor ?? "#9AA4B2");
          ctx.fill();
          ctx.font = `400 32px ${BODY}`;
          const lang = fit(ctx, r.language, 200);
          text(ctx, lang, x + 30, my, { size: 32, color: MUTED });
          x += 30 + ctx.measureText(lang).width + 30;
        }
        if (r.stars > 0 && x < 700) {
          ctx.fillStyle = "#FFC53D";
          drawStar(ctx, x + 14, my - 12, 15);
          text(ctx, fmt(r.stars), x + 36, my, { size: 32, weight: 600, color: "#FFC53D" });
        }
        // Share of the top repo, as a thin bar.
        rr(ctx, 230, y + 170, 400, 6, 3);
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.fill();
        rr(ctx, 230, y + 170, Math.max(6, 400 * (r.commits / max) * p), 6, 3);
        ctx.fillStyle = i === 0 ? "#7DD3FC" : "rgba(255,255,255,0.35)";
        ctx.fill();

        text(ctx, fmt(r.commits), W - 130, y + 104, { size: 60, weight: 700, font: DISPLAY, align: "right" });
        text(ctx, r.commits === 1 ? "commit" : "commits", W - 130, y + 152, { size: 30, align: "right", color: MUTED });
      }, 30);
    });
  },
};

const persona: Scene = {
  id: "persona",
  label: "Shipping style",
  bg: "#170B28",
  accent: "#FF7AD9",
  draw(ctx, t, w) {
    const P = PERSONAS[w.persona];
    enter(ctx, seg(t, 0, 0.2), () => text(ctx, "Your shipping style", W / 2, 400, { size: 60, weight: 500, font: DISPLAY, color: MUTED, align: "center" }));
    const p = seg(t, 0.1, 0.45);
    // Burst lines behind the badge.
    ctx.save();
    ctx.translate(W / 2, 870);
    ctx.strokeStyle = withAlpha(BADGES[w.persona].from, 0.35 * p);
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + t * 0.6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 300, Math.sin(a) * 300);
      ctx.lineTo(Math.cos(a) * (300 + 80 * p), Math.sin(a) * (300 + 80 * p));
      ctx.stroke();
    }
    ctx.restore();
    drawBadge(ctx, w.persona, W / 2, 870, 460, p);
    enter(ctx, seg(t, 0.35, 0.55), () => text(ctx, P.title, W / 2, 1300, { size: 96, weight: 700, font: DISPLAY, align: "center", max: W - 140 }));
    enter(ctx, seg(t, 0.45, 0.65), () => {
      const lines = wrapLines(ctx, P.line, 820, `400 48px ${BODY}`);
      lines.forEach((l, i) => text(ctx, l, W / 2, 1420 + i * 68, { size: 48, align: "center", color: MUTED }));
    });
  },
};

const outro: Scene = {
  id: "outro",
  label: "Summary",
  bg: "#0A0B10",
  accent: "#B8F25C",
  draw(ctx, t, w, a) {
    drawSummary(ctx, w, a, seg(t, 0, 0.35));
  },
};

/** The summary card: last story scene and the downloadable story image. */
export function drawSummary(ctx: Ctx, w: Wrap, a: Assets, p = 1) {
  const accent = "#B8F25C";
  enter(ctx, p, () => {
    text(ctx, `${w.year},`, 90, 340, { size: 110, weight: 700, font: DISPLAY });
    text(ctx, "shipped.", 90, 455, { size: 110, weight: 700, font: DISPLAY, color: accent });
  });
  enter(ctx, Math.min(1, p * 1.2), () => {
    rr(ctx, 90, 540, W - 180, 1080, 48);
    const g = ctx.createLinearGradient(90, 540, W - 90, 1620);
    g.addColorStop(0, "rgba(184,242,92,0.16)");
    g.addColorStop(1, "rgba(139,123,255,0.14)");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 2;
    ctx.stroke();

    avatarCircle(ctx, a, w, 200, 660, 70, accent);
    text(ctx, w.name ?? w.login, 300, 650, { size: 50, weight: 700, font: DISPLAY, max: 560 });
    text(ctx, "@" + w.login, 300, 705, { size: 36, color: MUTED, max: 560 });
    drawBadge(ctx, w.persona, W - 200, 665, 120, 1);

    const lang = w.languages[0];
    const cells: [string, string, string?][] = [
      ["Contributions", fmt(w.total), accent],
      ["Longest streak", `${w.longestStreak.length} ${w.longestStreak.length === 1 ? "day" : "days"}`],
      ["Active days", fmt(w.activeDays)],
      ["Top language", lang ? lang.name : "None", lang ? readable(lang.color) : undefined],
      ["Biggest day", w.bestDay.date ? formatDate(w.bestDay.date) : "None"],
      ["Power day", WEEKDAYS[w.weekdays.indexOf(Math.max(...w.weekdays))]],
    ];
    const cw = (W - 180 - 80 - 40) / 2;
    cells.forEach(([label, value, color], i) => {
      const x = 130 + (i % 2) * (cw + 40);
      const y = 800 + Math.floor(i / 2) * 210;
      rr(ctx, x, y, cw, 180, 28);
      ctx.fillStyle = "rgba(10,11,16,0.55)";
      ctx.fill();
      text(ctx, label, x + 36, y + 66, { size: 32, weight: 600, color: MUTED });
      text(ctx, value, x + 36, y + 140, { size: 58, weight: 700, font: DISPLAY, color: color ?? INK, max: cw - 72 });
    });
    text(ctx, PERSONAS[w.persona].title, W / 2, 1560, { size: 46, weight: 700, font: DISPLAY, align: "center", color: BADGES[w.persona].from });
  });
  enter(ctx, Math.max(0, p * 1.4 - 0.4), () => {
    text(ctx, "Get yours at", W / 2, 1700, { size: 36, align: "center", color: MUTED });
    text(ctx, `yearshipped.com/${w.login}`, W / 2, 1765, { size: 48, weight: 700, font: DISPLAY, align: "center", color: accent, max: W - 180 });
  });
}

// A quiet year (zero contributions) skips the scenes that would be empty.
export function buildScenes(w: Wrap): Scene[] {
  const list: Scene[] = [intro, total];
  if (w.total > 0) list.push(calendar, streak, rhythm);
  if (w.languages.length) list.push(languages);
  if (w.repos.length) list.push(repos);
  list.push(persona, outro);
  return list;
}

/** Draw one frame: backdrop, chrome, scene. Caller has scaled ctx to 1080x1920. */
export function drawFrame(ctx: Ctx, scenes: Scene[], index: number, t: number, w: Wrap, a: Assets) {
  const s = scenes[index];
  ctx.save();
  backdrop(ctx, s, t, index);
  if (s.id !== "outro") chrome(ctx, w);
  else {
    drawMark(ctx, 90, 120, 52);
    text(ctx, "YEARSHIPPED", 162, 158, { size: 30, weight: 700, font: DISPLAY, track: 3 });
  }
  s.draw(ctx, t, w, a);
  ctx.restore();
}

export function drawStoryImage(ctx: Ctx, w: Wrap, a: Assets) {
  ctx.save();
  backdrop(ctx, outro, 0.5, 0);
  drawMark(ctx, 90, 120, 52);
  text(ctx, "YEARSHIPPED", 162, 158, { size: 30, weight: 700, font: DISPLAY, track: 3 });
  drawSummary(ctx, w, a, 1);
  ctx.restore();
}

export async function loadFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all(FONT_LOADS.map((f) => document.fonts.load(f).catch(() => null)));
}

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
