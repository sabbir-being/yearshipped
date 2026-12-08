# YearShipped

Your year in code, from any GitHub username: story cards, a share image, a video and a public page.

```sh
npm install
echo "GITHUB_TOKEN=<a token with no scopes>" > .env
npm run dev
```

Built with vinext on Cloudflare Workers, D1 (cache) and R2 (share images). See `docs/HANDOFF.md`.
