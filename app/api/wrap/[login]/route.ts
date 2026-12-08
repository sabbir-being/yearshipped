import { getWrap, parseYear } from "@/lib/store";

// The same data the page shows, as JSON. Same cache, same per-IP limit.
export async function GET(req: Request, { params }: { params: Promise<{ login: string }> }) {
  const { login } = await params;
  const year = parseYear(new URL(req.url).searchParams.get("y") ?? undefined);
  const r = await getWrap(login, year, req.headers.get("cf-connecting-ip"));
  if (!r.ok) {
    const status = r.code === "not_found" || r.code === "organization" ? 404 : r.code === "invalid" ? 400 : r.code === "rate_limited" ? 429 : 502;
    return Response.json({ error: r.code, message: r.message }, { status });
  }
  return Response.json(r.wrap, { headers: { "cache-control": "public, max-age=300" } });
}
