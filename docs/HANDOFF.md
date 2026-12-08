# YearShipped handoff

A year in code from any GitHub username: story cards, a share image, a video
and a public page at `/username`. A Seylo product. Domain: yearshipped.com
(not bought yet as of 2026-12-08).

## Resume here

Built and verified locally on 2026-12-08. Repo: `sabbir-being/yearshipped`
(private, branch `main`, pushed 2026-12-08). **Not deployed.** Next, in order:

1. Sabbir buys `yearshipped.com`.
2. Cloudflare: create D1 `yearshipped` and R2 bucket `yearshipped-shares`
   (names are in `cloudflare.config.ts`), set the `GITHUB_TOKEN` secret, deploy,
   attach the domain.
3. Add the GitHub Actions push-to-deploy workflow (same pattern as the other
   Cloudflare repos).
4. R2 lifecycle rule: delete `og/` objects older than 30 days (each data
   refresh writes a new key; old ones are never read again).

## Decisions and why

- **Username only, no sign-in.** Fastest to try and to share. Costs us private
  contributions: those show only as a number (`restrictedContributionsCount`),
  and private repo names are filtered out in `lib/github.ts` regardless of
  which token is used.
- **Server token must have NO scopes.** It only needs public data. Locally,
  `.env` holds Sabbir's own `gh auth token`, which has `repo` scope. That is
  why the private-repo filter exists and must stay.
- **One canvas renderer (`lib/scenes.ts`) for the player, the story image and
  the video.** They can never drift apart. Every scene draws into 1080x1920 at
  progress `t`. The profile page beside it is real DOM, for accessibility and
  SEO.
- **Video is made in the visitor's browser.** WebCodecs + `mp4-muxer` gives a
  real MP4 faster than real time (33 s video encoded in about 12 s on desktop
  Chrome). Browsers without `VideoEncoder` fall back to recording the canvas in
  real time as WebM. No server cost per video.
- **The avatar is proxied (`/api/avatar/[login]`)** so the canvas stays
  same-origin and can be exported. A cross-origin image taints the canvas and
  `toBlob` / `VideoFrame` then throw.
- **D1 is a cache, created lazily** (`CREATE TABLE IF NOT EXISTS` once per
  isolate). Safe to drop. The current year is fresh for 6 hours, past years for
  30 days. On a GitHub error or rate limit, a stale copy is served instead of
  an error page.
- **Only cache misses are rate limited** (12 a minute per IP), because only
  misses spend GitHub quota.
- **Share image (`/og/[login]`)** uses `next/og` (satori + resvg wasm), and is
  stored in R2 under a key that includes the data's `generatedAt`, so a refresh
  makes a new image and crawlers never trigger a re-render.
- **Personas** are rule-based in `pickPersona` (`lib/wrap.ts`), checked in
  order. Badges are vector paths in `lib/badges.ts`, shared by the DOM and
  the canvas through `Path2D`.
- **Languages** are each public repo's commit count spread over its languages
  by byte size. Build files (Makefile, Dockerfile...) are ignored.
- **No hour-of-day stats.** GitHub's API returns commit times in UTC without
  the author's offset, so "night owl" would be wrong for most people.

## Gotchas found while building

- Satori: any `<div>` with more than one child, including mixed text like
  `@{login}, {year}`, needs `display: flex`. Use one template string instead.
- `aspect-ratio` plus `max-height` on the player squashes the canvas. The
  sticky player sets its width from the viewport height instead.
- The home page reads the current year, so it is `force-dynamic`. A
  prerendered home would freeze the year.

## Verified on 2026-12-08

Dev server and `npm run build` + `vite preview` (workerd): home, `/torvalds`,
the share image, the fallback share image for unknown users, the avatar proxy,
not-found / organization / invalid usernames, a full MP4 export (1080x1920,
33 s) that decodes, layout at 1920x1080 and at 375 px wide.

Not verified: a real Cloudflare deploy, Safari and Firefox video export.
