import { BADGES, HEX, MARK } from "@/lib/badges";
import type { PersonaId } from "@/lib/wrap";

export function PersonaBadge({ id, size = 96 }: { id: PersonaId; size?: number }) {
  const b = BADGES[id];
  const gid = `badge-${id}`;
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={b.from} />
          <stop offset="1" stopColor={b.to} />
        </linearGradient>
      </defs>
      <path d={HEX} fill={`url(#${gid})`} stroke={b.from} strokeWidth="6" strokeLinejoin="round" />
      {b.strokes.map((d) => (
        <path key={d} d={d} fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {b.fills?.map((d) => (
        <path key={d} d={d} fill="#fff" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d={MARK.box} fill="#B8F25C" />
      {MARK.bars.map((d) => (
        <path key={d} d={d} stroke="#0A0B10" strokeWidth="8" strokeLinecap="round" />
      ))}
    </svg>
  );
}
