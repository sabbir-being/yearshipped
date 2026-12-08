import { env } from "cloudflare:workers";
import { fetchWrap, LookupError, LOGIN_RE } from "./github";
import type { Wrap } from "./wrap";

const HOUR = 3_600_000;

let ready: Promise<unknown> | null = null;
function ensureSchema() {
  // The table is a cache: safe to create lazily, and safe to drop.
  ready ??= env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS wraps (
       login TEXT NOT NULL,
       year INTEGER NOT NULL,
       data TEXT NOT NULL,
       fetched_at INTEGER NOT NULL,
       PRIMARY KEY (login, year)
     )`,
  )
    .run()
    .catch((e) => {
      ready = null;
      throw e;
    });
  return ready;
}

export function currentYear() {
  return new Date().getUTCFullYear();
}

export function parseYear(raw: string | string[] | undefined) {
  const y = Number(Array.isArray(raw) ? raw[0] : raw);
  const now = currentYear();
  return Number.isInteger(y) && y >= 2008 && y <= now ? y : now;
}

function freshFor(year: number) {
  // A running year changes; a finished one does not.
  return year === currentYear() ? 6 * HOUR : 30 * 24 * HOUR;
}

export type Lookup = { ok: true; wrap: Wrap; fresh?: boolean } | { ok: false; code: LookupError["code"] | "invalid"; message: string };

export async function getWrap(rawLogin: string, year: number, ip: string | null): Promise<Lookup> {
  const login = rawLogin.trim().replace(/^@/, "");
  if (!LOGIN_RE.test(login)) {
    return { ok: false, code: "invalid", message: "That isn't a valid GitHub username." };
  }
  const key = login.toLowerCase();

  await ensureSchema();
  const row = await env.DB.prepare("SELECT data, fetched_at FROM wraps WHERE login = ? AND year = ?")
    .bind(key, year)
    .first<{ data: string; fetched_at: number }>();

  const cached = row ? (JSON.parse(row.data) as Wrap) : null;
  if (cached && Date.now() - row!.fetched_at < freshFor(year)) return { ok: true, wrap: cached };

  // Only cache misses cost us GitHub quota, so only they are limited.
  if (ip) {
    const { success } = await env.LOOKUP_LIMIT.limit({ key: ip });
    if (!success) {
      if (cached) return { ok: true, wrap: cached };
      return { ok: false, code: "rate_limited", message: "Too many lookups from your network. Try again in a minute." };
    }
  }

  try {
    const wrap = await fetchWrap(login, year, env.GITHUB_TOKEN);
    await env.DB.prepare(
      `INSERT INTO wraps (login, year, data, fetched_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (login, year) DO UPDATE SET data = excluded.data, fetched_at = excluded.fetched_at`,
    )
      .bind(key, year, JSON.stringify(wrap), Date.now())
      .run();
    return { ok: true, wrap, fresh: true };
  } catch (e) {
    // A stale year beats an error page.
    if (cached) return { ok: true, wrap: cached };
    if (e instanceof LookupError) return { ok: false, code: e.code, message: e.message };
    console.error("lookup failed", login, year, e);
    return { ok: false, code: "upstream", message: "Something went wrong talking to GitHub." };
  }
}

/** Cache-only read, for the share image and avatar routes. */
export async function getCachedWrap(login: string, year: number): Promise<Wrap | null> {
  await ensureSchema();
  const row = await env.DB.prepare("SELECT data FROM wraps WHERE login = ? AND year = ?")
    .bind(login.toLowerCase(), year)
    .first<{ data: string }>();
  return row ? (JSON.parse(row.data) as Wrap) : null;
}
