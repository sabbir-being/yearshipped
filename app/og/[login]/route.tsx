import { env } from "cloudflare:workers";
import { ImageResponse } from "next/og";
import { BADGES, HEX } from "@/lib/badges";
import { getWrap, parseYear } from "@/lib/store";
import { fmt, formatDate, PERSONAS, WEEKDAYS, type Wrap } from "@/lib/wrap";

// The 1200x630 share card. Rendered once per (person, year, data version)
// and kept in R2, so crawlers and repeat shares never re-render it.

const VERSION = 1;

async function font(req: Request, file: string) {
  const res = await env.ASSETS.fetch(new URL(`/fonts/${file}`, req.url));
  return res.arrayBuffer();
}

export async function GET(req: Request, { params }: { params: Promise<{ login: string }> }) {
  const { login } = await params;
  const year = parseYear(new URL(req.url).searchParams.get("y") ?? undefined);
  const r = await getWrap(login, year, req.headers.get("cf-connecting-ip"));
  const w = r.ok ? r.wrap : null;

  const key = w ? `og/v${VERSION}/${w.login.toLowerCase()}/${w.year}/${Date.parse(w.generatedAt)}.png` : null;
  if (key) {
    const hit = await env.SHARES.get(key);
    if (hit) return png(hit.body);
  }

  const [g500, g700, i400, i600] = await Promise.all([
    font(req, "space-grotesk-latin-500-normal.woff"),
    font(req, "space-grotesk-latin-700-normal.woff"),
    font(req, "inter-latin-400-normal.woff"),
    font(req, "inter-latin-600-normal.woff"),
  ]);
  const image = new ImageResponse(w ? <Card w={w} /> : <Fallback />, {
    width: 1200,
    height: 630,
    fonts: [
      { name: "Grotesk", data: g500, weight: 500 },
      { name: "Grotesk", data: g700, weight: 700 },
      { name: "Inter", data: i400, weight: 400 },
      { name: "Inter", data: i600, weight: 600 },
    ],
  });
  const buf = await image.arrayBuffer();
  if (key) await env.SHARES.put(key, buf, { httpMetadata: { contentType: "image/png" } });
  return png(buf);
}

function png(body: BodyInit) {
  return new Response(body, {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=3600, s-maxage=86400" },
  });
}

const LIME = "#B8F25C";

function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      <path d="M14 0 H50 A14 14 0 0 1 64 14 V50 A14 14 0 0 1 50 64 H14 A14 14 0 0 1 0 50 V14 A14 14 0 0 1 14 0 Z" fill={LIME} />
      <path d="M17 46 V38" stroke="#0A0B10" strokeWidth="8" strokeLinecap="round" />
      <path d="M32 46 V28" stroke="#0A0B10" strokeWidth="8" strokeLinecap="round" />
      <path d="M47 46 V18" stroke="#0A0B10" strokeWidth="8" strokeLinecap="round" />
    </svg>
  );
}

function Badge({ w, size }: { w: Wrap; size: number }) {
  const b = BADGES[w.persona];
  return (
    <svg width={size} height={size} viewBox="0 0 200 200">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={b.from} />
          <stop offset="1" stopColor={b.to} />
        </linearGradient>
      </defs>
      <path d={HEX} fill="url(#g)" stroke={b.from} strokeWidth="6" strokeLinejoin="round" />
      {b.strokes.map((d) => (
        <path key={d} d={d} fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {(b.fills ?? []).map((d) => (
        <path key={d} d={d} fill="#fff" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

/** The year as a compact week grid. */
function MiniGrid({ w }: { w: Wrap }) {
  const nz = w.days.filter((d) => d > 0).sort((a, b) => a - b);
  const q = (p: number) => nz[Math.min(nz.length - 1, Math.floor(nz.length * p))] ?? 1;
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  const alpha = (c: number) => (c <= 0 ? 0.07 : c <= q1 ? 0.3 : c <= q2 ? 0.5 : c <= q3 ? 0.75 : 1);
  const start = Date.parse(w.firstDay + "T00:00:00Z");
  const lead = new Date(start).getUTCDay();
  const cols: number[][] = [];
  const all = [...Array(lead).fill(-1), ...w.days];
  for (let i = 0; i < all.length; i += 7) cols.push(all.slice(i, i + 7));
  const cell = 9;
  return (
    <div style={{ display: "flex", gap: 3 }}>
      {cols.map((col, ci) => (
        <div key={ci} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          {col.map((c, ri) => (
            <div
              key={ri}
              style={{
                width: cell,
                height: cell,
                borderRadius: 2,
                background: c < 0 ? "transparent" : `rgba(184,242,92,${alpha(c)})`,
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function Card({ w }: { w: Wrap }) {
  const lang = w.languages[0];
  const stats: [string, string][] = [
    ["Longest streak", `${w.longestStreak.length} days`],
    ["Active days", fmt(w.activeDays)],
    ["Top language", lang?.name ?? "None"],
    ["Power day", WEEKDAYS[w.weekdays.indexOf(Math.max(...w.weekdays))]],
  ];
  return (
    <div
      style={{
        width: 1200,
        height: 630,
        display: "flex",
        flexDirection: "column",
        padding: "48px 60px",
        background: "radial-gradient(900px 500px at 100% 0%, rgba(139,123,255,0.28), transparent 60%), radial-gradient(700px 400px at 0% 100%, rgba(184,242,92,0.14), transparent 60%), #0A0B10",
        color: "#F4F5F7",
        fontFamily: "Inter",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <Mark size={40} />
          <div style={{ fontFamily: "Grotesk", fontWeight: 700, fontSize: 26, letterSpacing: 3 }}>YEARSHIPPED</div>
        </div>
        <div style={{ fontFamily: "Grotesk", fontWeight: 500, fontSize: 26, color: "rgba(244,245,247,0.6)" }}>{`yearshipped.com/${w.login}`}</div>
      </div>

      <div style={{ display: "flex", marginTop: 40, gap: 48, flex: 1 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={w.avatarUrl} width={72} height={72} style={{ borderRadius: 36 }} alt="" />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontFamily: "Grotesk", fontWeight: 700, fontSize: 34 }}>{(w.name ?? w.login).slice(0, 28)}</div>
              <div style={{ fontSize: 22, color: "rgba(244,245,247,0.6)" }}>{`@${w.login}, ${w.year}${w.partial ? " so far" : ""}`}</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 18, marginTop: 34 }}>
            <div style={{ fontFamily: "Grotesk", fontWeight: 700, fontSize: 132, lineHeight: 1, color: LIME }}>{fmt(w.total)}</div>
            <div style={{ fontFamily: "Grotesk", fontWeight: 700, fontSize: 40 }}>contributions</div>
          </div>
          <div style={{ display: "flex", marginTop: 34 }}>
            <MiniGrid w={w} />
          </div>
          {w.bestDay.date && (
            <div style={{ display: "flex", marginTop: 18, fontSize: 20, color: "rgba(244,245,247,0.6)" }}>
              {`Biggest day: ${formatDate(w.bestDay.date)}, ${fmt(w.bestDay.count)} contributions`}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", width: 330, gap: 14 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              padding: "16px 18px",
              borderRadius: 22,
              background: "rgba(255,255,255,0.06)",
            }}
          >
            <Badge w={w} size={64} />
            <div style={{ display: "flex", fontFamily: "Grotesk", fontWeight: 700, fontSize: 24, color: BADGES[w.persona].from }}>{PERSONAS[w.persona].title}</div>
          </div>
          {stats.map(([k, v]) => (
            <div key={k} style={{ display: "flex", flexDirection: "column", padding: "12px 18px", borderRadius: 18, background: "rgba(255,255,255,0.04)" }}>
              <div style={{ fontSize: 16, fontWeight: 600, color: "rgba(244,245,247,0.55)" }}>{k}</div>
              <div style={{ fontFamily: "Grotesk", fontWeight: 700, fontSize: 28 }}>{v}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Fallback() {
  return (
    <div
      style={{
        width: 1200,
        height: 630,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: 80,
        background: "radial-gradient(900px 500px at 100% 0%, rgba(139,123,255,0.28), transparent 60%), #0A0B10",
        color: "#F4F5F7",
      }}
    >
      <Mark size={72} />
      <div style={{ display: "flex", fontFamily: "Grotesk", fontWeight: 700, fontSize: 84, marginTop: 36 }}>See everything you shipped.</div>
      <div style={{ display: "flex", fontFamily: "Inter", fontSize: 32, marginTop: 16, color: "rgba(244,245,247,0.6)" }}>Your year in code, from any GitHub username.</div>
    </div>
  );
}
