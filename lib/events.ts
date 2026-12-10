import { env } from "cloudflare:workers";

// Daily counters for what people do on the site. One row per (day, event);
// no IP, no user agent, no username: just how many times it happened.

export const EVENTS = [
  "lookup", // a profile page was served
  "lookup_new", // ...and it needed a fresh GitHub fetch
  "music_on",
  "music_off",
  "image_saved",
  "image_shared",
  "video_made",
  "video_silent",
  "link_copied",
  "share_x",
  "share_linkedin",
  "readme_copied", // the GitHub profile card snippet was copied
  "card_served", // a profile card SVG was served (server side; mostly GitHub's image proxy)
] as const;
export type EventName = (typeof EVENTS)[number];

let ready: Promise<unknown> | null = null;
function ensure() {
  ready ??= env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS events (day TEXT NOT NULL, name TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, name))",
  )
    .run()
    .catch((e) => {
      ready = null;
      throw e;
    });
  return ready;
}

async function bump(keys: string[]) {
  try {
    await ensure();
    const day = new Date().toISOString().slice(0, 10);
    const stmt = env.DB.prepare("INSERT INTO events (day, name, count) VALUES (?, ?, 1) ON CONFLICT (day, name) DO UPDATE SET count = count + 1");
    await env.DB.batch(keys.map((k) => stmt.bind(day, k)));
  } catch (e) {
    // Counting must never break a page.
    console.warn("event count failed", e);
  }
}

/** `detail` adds a breakdown, e.g. image_saved:summary.ink.story */
export async function countEvent(name: EventName, detail?: string) {
  await bump([detail ? `${name}:${detail}` : name]);
}

// Link previews, crawlers and monitors, which are not visitors.
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|discord|slack|curl|wget|python|node-fetch|headless|lighthouse|monitor/i;

/**
 * A page view counted on the server, so ad blockers can't hide it (they block
 * the Cloudflare Web Analytics script, and this audience uses them a lot).
 * Stores the page kind, the referring domain and the country. Nothing else.
 */
export async function countView(kind: "home" | "profile", h: Headers) {
  const ua = h.get("user-agent") ?? "";
  if (!ua || BOT.test(ua)) return;
  // Background prefetches are not views.
  if (h.get("next-router-prefetch") || /prefetch/i.test(h.get("sec-purpose") ?? h.get("purpose") ?? "")) return;
  const keys = [`view:${kind}`];
  const ref = h.get("referer");
  if (ref) {
    try {
      const host = new URL(ref).hostname.replace(/^www\./, "");
      if (host && !host.endsWith("yearshipped.com")) keys.push(`ref:${host.slice(0, 60)}`);
    } catch {
      // ignore a malformed referrer
    }
  } else keys.push("ref:direct");
  const cc = h.get("cf-ipcountry");
  if (cc && /^[A-Z]{2}$/.test(cc)) keys.push(`country:${cc}`);
  await bump(keys);
}
