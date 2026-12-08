# YearShipped handoff

A year in code from any GitHub username: story cards, a share image, a video
and a public page at `/username`. A Seylo product. Domain: yearshipped.com
(not bought yet as of 2026-12-08).

## Resume here

2026-12-08: `yearshipped.com` bought on Cloudflare Registrar (zone on Cloudflare
nameservers). D1 `yearshipped` (id d163d1fc-7b84-464b-a7cc-ae9bf981d875, ENAM)
and R2 `yearshipped-shares` (ENAM) created. Repo `sabbir-being/yearshipped`
(private, `main`). Repo variable `CLOUDFLARE_ACCOUNT_ID` set.

**Not live yet.** The first deploy was refused by design: a new
Worker can't be created without its required `GITHUB_TOKEN` secret. Waiting on
Sabbir for two things:

1. A classic GitHub token with NO scopes, written by him into
   `.secrets.production` (gitignored) as `GITHUB_TOKEN=...`. Then run
   `npx vite build` (if needed) and `npx cf deploy --prebuilt --secrets-file .secrets.production`.
   The secret then lives on the Worker, so later deploys don't need the file.
2. `gh secret set CLOUDFLARE_API_TOKEN --repo sabbir-being/yearshipped` with the
   shared "GitHub deploys (all projects)" token. Only then push `main`, since a
   push IS a deploy.

After that: `bash scripts/check-live.sh` against the live site, and an R2
lifecycle rule deleting `og/` objects older than 30 days.

## Deploys

Push to `main` deploys (`.github/workflows/deploy.yml`): generate Worker types,
type check, `vinext-cloudflare deploy`, then `scripts/check-live.sh <sha>`,
which waits for `/api/version` to report the commit and then checks the home
page, a profile, an unknown user, the wrap API, the share PNG, the avatar
proxy, fonts and the www -> apex redirect. Custom domains (apex and www) are
declared in `cloudflare.config.ts` and applied on deploy; `proxy.ts` does the
www redirect.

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
