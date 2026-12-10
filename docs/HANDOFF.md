# YearShipped handoff

A year in code from any GitHub username: story cards, a share image, a video
and a public page at `/username`. A Seylo product. Domain: yearshipped.com
(not bought yet as of 2026-12-08).

## Resume here

**LIVE at https://yearshipped.com since 2026-12-08** (apex + www, www 301s to
apex). Deployed from the PC with `cf deploy --prebuilt`. All 8 checks in
`scripts/check-live.sh` pass, and a real submit from the home form works in a
browser with no console errors.

Resources: domain on Cloudflare Registrar; D1 `yearshipped`
(d163d1fc-7b84-464b-a7cc-ae9bf981d875, ENAM); R2 `yearshipped-shares` (ENAM);
Worker secret `GITHUB_TOKEN` = a classic GitHub token with NO scopes (Sabbir's,
also in gitignored `.secrets.production` and `.env`). Repo
`sabbir-being/yearshipped` (PUBLIC since 2026-12-10, MIT, `main`), variable `CLOUDFLARE_ACCOUNT_ID` set.

Still open:

1. **Push-to-deploy is not active yet.** Repo secret `CLOUDFLARE_API_TOKEN` is
   missing: Sabbir never stored the shared "GitHub deploys (all projects)"
   token. Until it is set, the workflow skips the deploy with a warning, so
   deploy by hand: `GITHUB_SHA=$(git rev-parse HEAD) npx vite build && npx cf deploy --prebuilt`.
   The Worker keeps its secret across deploys, so no secrets file is needed.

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

- **Video soundtrack is synthesized in code (`lib/audio.ts`)**, rendered with
  an OfflineAudioContext: original music (Am F C G at 133.3 BPM, so a 3.6 s
  card is exactly two bars) plus effects tied to the cards (whoosh on each
  card change, ticks on the count-ups, bells on the shipping style, an impact
  on the summary). No samples, nothing to license, nothing to host. It renders
  while the frames encode, then goes in as AAC (Opus if AAC can't be encoded;
  the WebM fallback records it live). An audio failure gives a silent video,
  never no video.

- **Music on the page (2026-12-08).** The profile's story player plays the
  same soundtrack (rendered in the browser at 32 kHz, played as a WAV through
  an `<audio>` element so the iPhone silent switch doesn't mute it). Cards are
  7.2 s there (four bars) and follow the audio clock while it plays, so skips,
  back and pause move the music too. Browsers refuse sound without a tap, so it
  tries to start on load (works when the visitor typed on our home page) and
  otherwise starts on the first tap anywhere, showing "Tap for sound". The
  speaker button's "off" is remembered in localStorage (`ys-music`). The home
  page demo stays silent.

- **Share kit (2026-12-08).** `lib/cards.ts` draws share cards: 4 styles
  (Summary, Big number, Calendar, Stack) x 5 themes (Ink, Paper, Violet,
  Coral, Ocean) x 4 sizes (Story 1080x1920, Portrait 1080x1350, Square
  1080x1080, Wide 1200x630). Each style lays itself out per shape; nothing is
  squashed. The preview canvas on the page IS the full-size PNG that gets
  saved. Video comes as Vertical or Square; square sets the story card in the
  middle of a 1080x1080 frame filled with that card's own background (the
  nine story layouts are tall, so they are framed rather than redesigned).
  Inspired by git-wrapped's summary card (pick layout + colours + save), our
  own designs. Review every combination at `/lab/cards?theme=ink` or
  `/lab/cards?size=portrait` (dev only, 404 in production).

- **GitHub profile card (LIVE 2026-12-10, e4e65fb).** Verified through GitHub: its markdown renderer keeps the `<picture>` theme switch and camo serves the SVG. `/card/<login>.svg`
  (`app/card/[login]/route.ts`, drawn by `lib/readmeCard.ts`), 495x215 like
  github-readme-stats so it sits next to those cards. `?theme=light`, `?y=2025`.
  Without `?y` it shows the current year, except in January, when it shows the
  year that just ended. The profile page has a "Put it on your GitHub profile"
  section (`components/ReadmeEmbed.tsx`) with a `<picture>` snippet that
  follows the viewer's GitHub theme. Why: every profile that embeds it shows a
  link back to us, and the card qualifies YearShipped for the Tools section of
  abhisheknaiidu/awesome-github-profile-readme (about 32k stars).
  Rules that matter: GitHub serves README images through its camo proxy inside
  `<img>`, so the SVG uses system fonts and no external images. Errors return
  200 with a message card (a 404 shows as a broken image). The rate limit is
  keyed `card:<login>`, not by IP, because camo fetches from a few shared IPs.
  The only animation is a grid shimmer from opacity 0.3: a fade from 0 left
  cards blank in renderers that snapshot the first frame (seen in headless
  Chrome). Events: `card_served` (server), `readme_copied` (browser).

- **Storage cleanup (2026-12-08):** R2 `yearshipped-shares` has a lifecycle
  rule deleting `og/` objects 30 days after creation, next to Cloudflare's
  default 7-day multipart-abort rule. `cf r2 buckets lifecycle replace`
  replaces ALL rules, so always include the default one.
- **Greeting:** `firstName()` in `lib/wrap.ts` skips prefixes such as "Md.",
  "Mohammad", "Mst." and titles, so "Md. Sabbir Howlader" gets "Hey Sabbir,".

- **SEO (2026-12-08).** `app/robots.ts`, `app/sitemap.ts` (home only; profile
  pages spread through shared links, and listing every username would be thin
  pages), `app/manifest.ts`, favicons in `public/`, home share image
  `public/og.png`, WebApplication JSON-LD on the home page, canonical URLs.
  Search Console: Domain property `yearshipped.com` in Sabbir's Google account,
  verified by a DNS TXT record on the Cloudflare zone (comment "Google Search
  Console verification"; do not delete it), sitemap submitted, home page
  indexing requested.
- **Seylo cross-links:** seylo.chat header and "More from Seylo" footer link
  here; this footer links Seylo, BlurChat and SDM.

- **Analytics (2026-12-08).** Two layers, no cookies:
  1. Cloudflare Web Analytics (site tag 1a3a0f833f1d4081a548b8108dd67915,
     beacon in `app/layout.tsx`): dashboard > Analytics & Logs > Web
     Analytics > yearshipped.com. Ad blockers and Brave block it, so it
     undercounts this audience.
  2. Daily counters in D1 table `events (day, name, count)`, written by
     `lib/events.ts`. Server-side: `view:home`, `view:profile`, `ref:<domain>`
     (or `ref:direct`), `country:<CC>`, `lookup`, `lookup_new` (bots, link
     previews and prefetches skipped). Browser, via `/api/event` (allowlist):
     `music_on/off`, `image_saved|image_shared:<style.theme.size>`,
     `video_made|video_silent:<vertical|square>`, `link_copied`,
     `share_x`, `share_linkedin`. No IP, user agent or username stored.
     Read them with:
     `npx cf d1 query d163d1fc-7b84-464b-a7cc-ae9bf981d875 --sql "SELECT name, SUM(count) c FROM events GROUP BY name ORDER BY c DESC"`

## Gotchas found while building

- **The Workers clock reads 0 (1970) at module load (hit 2026-12-10).** A year
  computed at the top level of `app/layout.tsx` put "GitHub Wrapped 1970" in the
  live home title for about 5 minutes. `new Date()` is only real inside a
  request, so anything date-based goes in a function (`generateMetadata`, a
  route handler, a component), never at module scope. The local dev server did
  not show it.

- `/robots.txt`, `/sitemap.xml`, `/favicon.ico` used to fall through to the
  `[login]` route and return an HTML page with status 200. Metadata routes take
  priority now, and `[login]` calls `notFound()` for anything that can't be a
  GitHub username, so junk URLs get a real 404.

- **Grid columns must be allowed to shrink.** A Tailwind `grid` with no
  `grid-cols-*` has an `auto` track sized by content, so one long repo name
  (with `truncate`!) widened the Languages and Top repositories cards past a
  phone screen. Every grid here uses `grid-cols-1` (minmax(0,1fr)) and
  `minmax(0,1fr)` in custom tracks. Inputs keep a built-in width too: the
  username input is `w-0 flex-1`. All pages checked at 320 to 1920 px.

- **iPhone videos were silent (fixed 2026-12-08).** Safari's AudioEncoder
  (iOS 26+) hands back a whole 39-byte ES descriptor as the AAC "description"
  instead of the 2-byte AudioSpecificConfig. mp4-muxer wrapped it again, so
  players read "22050 Hz, 0 channels" and dropped the track. The audio data was
  fine: patching the header in Sabbir's own file made it play. `lib/video.ts`
  now always writes `11 90` (AAC-LC, 48 kHz, stereo) itself. iPhones without
  AudioEncoder (before iOS 26) record in real time with MediaRecorder instead,
  using an AudioContext created inside the tap (`ShareActions.tsx`), and any
  video that still ends up silent says so on the button.

- GraphQL `organization(login:)` needs `read:org` even for public orgs, so it
  broke every lookup with the no-scope production token. Use
  `repositoryOwner(login:) { __typename }`, which needs no scope. Local dev
  now uses the same no-scope token so this can't be masked again.
- `grep -q` in a `set -o pipefail` script: grep exits early, curl gets a broken
  pipe, and the pipeline "fails" on a page that is fine. Read the body first.
- Soundtrack speed: building every note from oscillators and filters in one
  graph (~3000 nodes) took 24 s; creating them per 0.6 s window with
  `OfflineAudioContext.suspend()` got 7 s alone but ~20 s while sharing the
  main thread with the video encoder (each window is a main-thread handoff).
  Now each distinct sound (~25) is rendered once into a buffer and the song
  plays buffers, one node per note, created per bar: 2.9 s in Edge, same mix.
- The video encoder needs real back-pressure: wait on its `dequeue` event while
  `encodeQueueSize > 4`. Edge's H.264 encoder does ~70 fps at 1080x1920;
  without waiting, drawing ran ahead, frames piled up in memory, and the
  progress bar sat at 91% for 20 s. A full video takes ~18 s in Edge, ~10 s in
  Chromium/Electron.
- Background tabs clamp `setTimeout` to 1 s, so yielding with it made the
  video take minutes if the visitor switched tabs. `lib/video.ts` yields with a
  `MessageChannel` instead: a full video with sound now takes about 10 s even
  in a hidden tab.
- This PC's DNS cached yearshipped.com as missing from before the purchase.
  Test with `curl --resolve yearshipped.com:443:104.21.40.164` until it clears.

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
