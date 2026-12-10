import { countEvent } from "@/lib/events";
import { parseTheme, renderCard, renderMessage } from "@/lib/readmeCard";
import { currentYear, getWrap, parseYear } from "@/lib/store";

// The live README card: /card/<login>.svg[?theme=light][&y=2025]
// Without ?y it shows the current year, except in January, when the year that
// just ended is still the one people want on their profile.

function defaultYear() {
  return new Date().getUTCMonth() === 0 ? currentYear() - 1 : currentYear();
}

export async function GET(req: Request, { params }: { params: Promise<{ login: string }> }) {
  const url = new URL(req.url);
  const theme = parseTheme(url.searchParams.get("theme"));
  const rawY = url.searchParams.get("y");
  const year = rawY ? parseYear(rawY) : defaultYear();
  const login = decodeURIComponent((await params).login).replace(/\.svg$/i, "");

  // GitHub fetches README images from a few proxy IPs, so a per-IP limit would
  // block everyone at once. Limit per username instead: a miss happens at most
  // once per cache window per person anyway.
  const r = await getWrap(login, year, `card:${login.toLowerCase()}`);

  if (!r.ok) {
    const [title, line] =
      r.code === "not_found"
        ? ["User not found", `There is no GitHub user called @${login.slice(0, 39)}.`]
        : r.code === "organization"
          ? ["That's an organization", "YearShipped cards are for people, not organizations."]
          : r.code === "invalid"
            ? ["Not a GitHub username", "Check the link in your README."]
            : ["Back in a minute", "GitHub is busy right now. This card will fill in shortly."];
    // 200 so GitHub's image proxy shows the message instead of a broken image.
    return svg(renderMessage(theme, title, line), "public, max-age=300");
  }

  await countEvent("card_served");
  // The data is refreshed every 6 hours, so let proxies keep it a while.
  return svg(renderCard(r.wrap, theme), "public, max-age=14400, s-maxage=14400, stale-while-revalidate=86400");
}

function svg(body: string, cache: string) {
  return new Response(body, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": cache,
      // An SVG opened directly must not be able to run anything.
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
      "x-content-type-options": "nosniff",
    },
  });
}
