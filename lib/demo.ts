import { dayStats, pickPersona, type Wrap } from "./wrap";

// A made-up developer for the home page preview. Deterministic, so the
// server and the browser draw the same thing.
export function demoWrap(year: number, today = new Date()): Wrap {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const jan1 = Date.UTC(year, 0, 1);
  const end = Math.min(Date.UTC(year, 11, 31), Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const n = Math.floor((end - jan1) / 86_400_000) + 1;
  const days: number[] = [];
  for (let i = 0; i < n; i++) {
    const dow = new Date(jan1 + i * 86_400_000).getUTCDay();
    const wave = 0.55 + 0.45 * Math.sin((i / 365) * Math.PI * 2 - 1.2);
    const busy = rand() < (dow === 0 || dow === 6 ? 0.35 : 0.78) * wave + 0.1;
    days.push(busy ? Math.round(1 + rand() * 9 * wave + (rand() < 0.04 ? 18 : 0)) : 0);
  }
  const firstDay = new Date(jan1).toISOString().slice(0, 10);
  const total = days.reduce((a, b) => a + b, 0);
  const base = {
    v: 1 as const,
    login: "shipwright",
    name: "Demo Developer",
    avatarUrl: "",
    joinedYear: 2017,
    year,
    partial: end < Date.UTC(year, 11, 31),
    generatedAt: new Date(jan1).toISOString(),
    total,
    commits: Math.round(total * 0.71),
    pullRequests: Math.round(total * 0.12),
    reviews: Math.round(total * 0.1),
    issues: Math.round(total * 0.07),
    newRepos: 6,
    privateCount: 0,
    days,
    firstDay,
    ...dayStats(days, firstDay),
    languages: [
      { name: "TypeScript", color: "#3178c6", share: 0.46 },
      { name: "Go", color: "#00ADD8", share: 0.22 },
      { name: "Rust", color: "#dea584", share: 0.14 },
      { name: "Python", color: "#3572A5", share: 0.1 },
      { name: "CSS", color: "#663399", share: 0.08 },
    ],
    repos: [
      { name: "shipwright/harbor", commits: 412, stars: 1840, language: "TypeScript", languageColor: "#3178c6" },
      { name: "shipwright/tidewatch", commits: 238, stars: 312, language: "Go", languageColor: "#00ADD8" },
      { name: "shipwright/anchor-rs", commits: 151, stars: 96, language: "Rust", languageColor: "#dea584" },
      { name: "open-docks/dockyard", commits: 64, stars: 5210, language: "TypeScript", languageColor: "#3178c6" },
    ],
  };
  return { ...base, persona: pickPersona(base) };
}
