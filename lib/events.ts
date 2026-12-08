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

/** `detail` adds a breakdown, e.g. image_saved:summary.ink.story */
export async function countEvent(name: EventName, detail?: string) {
  try {
    await ensure();
    const day = new Date().toISOString().slice(0, 10);
    const key = detail ? `${name}:${detail}` : name;
    await env.DB.prepare("INSERT INTO events (day, name, count) VALUES (?, ?, 1) ON CONFLICT (day, name) DO UPDATE SET count = count + 1")
      .bind(day, key)
      .run();
  } catch (e) {
    // Counting must never break a page.
    console.warn("event count failed", e);
  }
}
