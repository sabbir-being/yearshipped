// The shape of one person's year. Everything the story cards, the profile
// page, the share image and the video draw comes from this object, so it is
// computed once on the server and cached as JSON.

export type Lang = { name: string; color: string; share: number };

export type Repo = {
  name: string; // owner/name
  commits: number;
  stars: number;
  language: string | null;
  languageColor: string | null;
};

export type PersonaId =
  | "gatekeeper"
  | "weekend"
  | "marathoner"
  | "polyglot"
  | "sprinter"
  | "collaborator"
  | "daily"
  | "quiet"
  | "steady";

export type Wrap = {
  v: 1;
  login: string;
  name: string | null;
  avatarUrl: string;
  joinedYear: number;
  year: number;
  partial: boolean; // the year is still running
  generatedAt: string;

  total: number;
  commits: number;
  pullRequests: number;
  reviews: number;
  issues: number;
  newRepos: number;
  privateCount: number; // contributions in private repos (a count only, never names)

  // One entry per day of the year, oldest first. Days after today are absent.
  days: number[];
  firstDay: string; // YYYY-MM-DD of days[0]

  activeDays: number;
  longestStreak: { length: number; start: string | null; end: string | null };
  bestDay: { date: string | null; count: number };
  weekdays: number[]; // Sun..Sat totals
  months: number[]; // Jan..Dec totals
  weekendShare: number;

  languages: Lang[];
  repos: Repo[];
  persona: PersonaId;
};

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const PERSONAS: Record<PersonaId, { title: string; line: string }> = {
  gatekeeper: { title: "The Gatekeeper", line: "You reviewed more code than you wrote. Every merge went through you." },
  weekend: { title: "The Weekend Warrior", line: "Saturdays and Sundays were your best shipping days." },
  marathoner: { title: "The Marathoner", line: "You kept a streak going for months. Consistency is your superpower." },
  polyglot: { title: "The Polyglot", line: "You switched languages without breaking stride." },
  sprinter: { title: "The Sprinter", line: "When you go, you go hard. A few huge days carried the year." },
  collaborator: { title: "The Collaborator", line: "Pull requests are how you talk. You shipped with other people." },
  daily: { title: "The Daily Shipper", line: "You showed up on most days of the year. Small steps, every day." },
  quiet: { title: "The Quiet Builder", line: "A calm year on the public graph. The best work is sometimes off it." },
  steady: { title: "The Steady Shipper", line: "Even pace, no drama. You kept shipping all year." },
};

const DAY_MS = 86_400_000;

export function isoDay(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function dayIndexToDate(wrap: Pick<Wrap, "firstDay">, i: number) {
  return isoDay(Date.parse(wrap.firstDay + "T00:00:00Z") + i * DAY_MS);
}

export function formatDate(iso: string | null, withYear = false) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

export function fmt(n: number) {
  return n.toLocaleString("en-US");
}

/** Everything derived from the per-day counts. */
export function dayStats(days: number[], firstDay: string) {
  const start = Date.parse(firstDay + "T00:00:00Z");
  let active = 0;
  let best = { date: null as string | null, count: 0 };
  let run = 0;
  let runStart = 0;
  let longest = { length: 0, start: null as string | null, end: null as string | null };
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  const months = new Array(12).fill(0);
  let weekend = 0;
  let total = 0;

  days.forEach((c, i) => {
    const ms = start + i * DAY_MS;
    const d = new Date(ms);
    total += c;
    weekdays[d.getUTCDay()] += c;
    months[d.getUTCMonth()] += c;
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) weekend += c;
    if (c > 0) {
      active++;
      if (run === 0) runStart = i;
      run++;
      if (run > longest.length) {
        longest = { length: run, start: isoDay(start + runStart * DAY_MS), end: isoDay(ms) };
      }
      if (c > best.count) best = { date: isoDay(ms), count: c };
    } else {
      run = 0;
    }
  });

  return {
    activeDays: active,
    longestStreak: longest,
    bestDay: best,
    weekdays,
    months,
    weekendShare: total > 0 ? weekend / total : 0,
  };
}

export function pickPersona(w: Omit<Wrap, "persona">): PersonaId {
  const meaningfulLangs = w.languages.filter((l) => l.share >= 0.06).length;
  if (w.total < 30) return "quiet";
  if (w.reviews >= 20 && w.reviews >= w.pullRequests * 1.5 && w.reviews >= w.commits * 0.5) return "gatekeeper";
  if (w.weekendShare >= 0.35 && w.total >= 50) return "weekend";
  if (w.longestStreak.length >= 60) return "marathoner";
  if (meaningfulLangs >= 5) return "polyglot";
  if (w.total >= 80 && w.bestDay.count >= w.total * 0.08) return "sprinter";
  if (w.pullRequests >= 20 && w.pullRequests >= w.commits * 0.3) return "collaborator";
  if (w.activeDays >= 200) return "daily";
  return "steady";
}

// Words that open a name but aren't what anyone is called: "Md." (Mohammad),
// "Mst.", "Sk." and titles. "Md. Sabbir Howlader" is greeted as "Sabbir".
const NAME_PREFIXES = new Set([
  "md", "mohammad", "muhammad", "mohammed", "muhammed", "mohamed", "mohd", "mst", "most", "sk", "sheikh", "shaikh",
  "mr", "mrs", "ms", "dr", "prof", "engr", "sir",
]);

/** The name to greet someone by. */
export function firstName(w: Pick<Wrap, "name" | "login">) {
  const words = (w.name ?? "").trim().split(/\s+/).filter(Boolean);
  const first = words.find((x) => !NAME_PREFIXES.has(x.toLowerCase().replace(/\.+$/, "")));
  return (first ?? words[words.length - 1] ?? w.login).slice(0, 22);
}
