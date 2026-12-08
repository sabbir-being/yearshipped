import { fmt, formatDate, MONTHS, type Wrap } from "@/lib/wrap";

/** The classic 53-week grid, as one SVG. */
export default function Heatmap({ wrap }: { wrap: Wrap }) {
  const cell = 13;
  const gap = 3;
  const step = cell + gap;
  const jan1 = Date.UTC(wrap.year, 0, 1);
  const lead = new Date(jan1).getUTCDay();
  const dayCount = (Date.UTC(wrap.year + 1, 0, 1) - jan1) / 86_400_000;
  const weeks = Math.ceil((lead + dayCount) / 7);
  const offset = (Date.parse(wrap.firstDay + "T00:00:00Z") - jan1) / 86_400_000;

  const nz = wrap.days.filter((d) => d > 0).sort((a, b) => a - b);
  const q = (p: number) => nz[Math.min(nz.length - 1, Math.floor(nz.length * p))] ?? 1;
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  const level = (c: number) => (c <= 0 ? 0 : c <= q1 ? 1 : c <= q2 ? 2 : c <= q3 ? 3 : 4);
  const fills = ["rgba(255,255,255,0.06)", "rgba(184,242,92,0.28)", "rgba(184,242,92,0.5)", "rgba(184,242,92,0.75)", "#B8F25C"];

  const top = 18;
  const width = weeks * step;
  const height = top + 7 * step;

  const cells = [];
  for (let d = 0; d < dayCount; d++) {
    const pos = lead + d;
    const x = Math.floor(pos / 7) * step;
    const y = top + (pos % 7) * step;
    const i = d - offset;
    const has = i >= 0 && i < wrap.days.length;
    const c = has ? wrap.days[i] : -1;
    const date = new Date(jan1 + d * 86_400_000).toISOString().slice(0, 10);
    cells.push(
      <rect
        key={d}
        x={x}
        y={y}
        width={cell}
        height={cell}
        rx={3}
        fill={c < 0 ? "transparent" : fills[level(c)]}
        stroke={c < 0 ? "rgba(255,255,255,0.06)" : date === wrap.bestDay.date ? "#fff" : "none"}
        strokeWidth={date === wrap.bestDay.date ? 1.5 : 1}
      >
        <title>{c < 0 ? formatDate(date) : `${fmt(c)} on ${formatDate(date)}`}</title>
      </rect>,
    );
  }

  const labels = MONTHS.map((m, i) => {
    const d = (Date.UTC(wrap.year, i, 1) - jan1) / 86_400_000;
    return (
      <text key={m} x={Math.floor((lead + d) / 7) * step} y={11} fontSize={10} fill="rgba(244,245,247,0.5)">
        {m.slice(0, 3)}
      </text>
    );
  });

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={`Contribution calendar for ${wrap.year}`}>
      {labels}
      {cells}
    </svg>
  );
}
