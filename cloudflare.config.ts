import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "yearshipped",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-08",
    compatibilityFlags: ["nodejs_compat"],
    // www is served too, and proxy.ts sends it to the bare domain.
    domains: ["yearshipped.com", "www.yearshipped.com"],
    observability: { enabled: true },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*", "!/fonts/*", "!/seylo/*", "!/favicon.ico", "!/og.png", "!/apple-touch-icon.png", "!/icon-*.png", "!/social/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      // Each person's year, cached so repeat visits never touch GitHub.
      DB: bindings.d1({ name: "yearshipped", id: "d163d1fc-7b84-464b-a7cc-ae9bf981d875" }),
      // Rendered share images (the 1200x630 card), keyed by login/year.
      SHARES: bindings.r2({ name: "yearshipped-shares" }),
      // A GitHub token with NO scopes. It only reads public data.
      GITHUB_TOKEN: bindings.secret(),
      // Cache misses per visitor IP: 12 a minute is plenty for a person.
      LOOKUP_LIMIT: bindings.rateLimit({ namespace: "1801", simple: { limit: 12, period: 60 } }),
    },
  }),
});
