import { LOGIN_RE } from "@/lib/github";
import { getCachedWrap, parseYear } from "@/lib/store";

// Same-origin copy of the GitHub avatar, so the canvas can export images and
// video without being "tainted" by a cross-origin picture.
export async function GET(req: Request, { params }: { params: Promise<{ login: string }> }) {
  const { login } = await params;
  if (!LOGIN_RE.test(login)) return new Response("Bad username", { status: 400 });
  const year = parseYear(new URL(req.url).searchParams.get("y") ?? undefined);

  const wrap = await getCachedWrap(login, year);
  let src = wrap?.avatarUrl ?? `https://github.com/${login}.png?size=400`;
  const host = new URL(src).hostname;
  if (host !== "avatars.githubusercontent.com" && host !== "github.com") src = `https://github.com/${login}.png?size=400`;

  const res = await fetch(src, { headers: { "user-agent": "yearshipped" } });
  if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) {
    return new Response("No avatar", { status: 404 });
  }
  return new Response(res.body, {
    headers: {
      "content-type": res.headers.get("content-type")!,
      "cache-control": "public, max-age=86400",
    },
  });
}
