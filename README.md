<div align="center">

# YearShipped

**Your GitHub Wrapped: a year in code from any GitHub username.**

Story cards, share images, a 30 second video with its own music, and a live card for your GitHub profile.
Free, no sign-in, public data only.

[**yearshipped.com**](https://yearshipped.com)

<a href="https://yearshipped.com/sabbir-being"><picture><source media="(prefers-color-scheme: dark)" srcset="https://yearshipped.com/card/sabbir-being.svg"><img alt="A live YearShipped card" src="https://yearshipped.com/card/sabbir-being.svg?theme=light"></picture></a>

</div>

## What you get

- **Story cards:** total contributions, longest streak, busiest day, the contribution calendar, top languages, top repositories and a "shipping style" persona.
- **Share images:** 4 card styles, 5 colour themes and 4 sizes, from stories to wide link posts.
- **A video of your year:** a 30 second MP4, vertical or square, with original music. Made in your browser.
- **A live GitHub profile card:** the card above, which updates itself and follows the viewer's light or dark theme.

## Put the card on your GitHub profile

Paste this into the README of the repository named after your username, with your username in place of `YOUR-USERNAME`:

```html
<a href="https://yearshipped.com/YOUR-USERNAME"><picture><source media="(prefers-color-scheme: dark)" srcset="https://yearshipped.com/card/YOUR-USERNAME.svg"><img alt="My year in code on YearShipped" src="https://yearshipped.com/card/YOUR-USERNAME.svg?theme=light"></picture></a>
```

Options: `?theme=light` for the light card, `?y=2025` for a past year.

## How it works

- **Public data only.** It reads the public contribution calendar and public repositories through the GitHub GraphQL API, with a token that has no scopes. There is no sign-in. Private work appears only as a count, never by name.
- **One renderer for everything.** The story player, the share image and the video all draw from the same canvas code (`lib/scenes.ts`), so they can never drift apart.
- **The video is encoded in your browser** with WebCodecs and `mp4-muxer`, faster than real time. Nothing is rendered on a server.
- **The music is synthesized in code** with an `OfflineAudioContext`. There are no audio files.
- **Runs on Cloudflare Workers** (built with [vinext](https://github.com/cloudflare/vinext)), with D1 as a cache and R2 for share images.

## Run it locally

```sh
npm install
echo "GITHUB_TOKEN=<a classic GitHub token with no scopes>" > .env
npm run dev -- --port 3480
```

Build notes and the reasoning behind each decision are in [`docs/HANDOFF.md`](docs/HANDOFF.md).

## License

[MIT](LICENSE). Made by [Seylo](https://seylo.chat).
