import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PersonaBadge } from "@/components/Badge";
import Heatmap from "@/components/Heatmap";
import ReadmeEmbed from "@/components/ReadmeEmbed";
import ShareActions from "@/components/ShareActions";
import StoryPlayer from "@/components/StoryPlayer";
import UsernameForm from "@/components/UsernameForm";
import { IconStar } from "@/components/icons";
import { countEvent, countView } from "@/lib/events";
import { currentYear, getWrap, parseYear } from "@/lib/store";
import { dayIndexToDate, fmt, formatDate, MONTHS, PERSONAS, WEEKDAYS, type Wrap } from "@/lib/wrap";

type Props = {
  params: Promise<{ login: string }>;
  searchParams: Promise<{ year?: string }>;
};

const SITE = "https://yearshipped.com";

const lookup = cache(async (login: string, year: number) => {
  const h = await headers();
  return getWrap(login, year, h.get("cf-connecting-ip"));
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { login } = await params;
  const year = parseYear((await searchParams).year);
  const r = await lookup(login, year);
  if (!r.ok) return { title: "YearShipped", robots: { index: false } };
  const w = r.wrap;
  const title = `${w.name ?? w.login}'s GitHub Wrapped ${w.year} | YearShipped`;
  const description = `GitHub Wrapped ${w.year} for @${w.login}: ${fmt(w.total)} contributions, a ${w.longestStreak.length}-day streak${w.languages[0] ? `, mostly ${w.languages[0].name}` : ""}. ${PERSONAS[w.persona].title}.`;
  const og = `/og/${w.login}?y=${w.year}&v=${Date.parse(w.generatedAt)}`;
  return {
    title,
    description,
    alternates: { canonical: `/${w.login}${w.year === currentYear() ? "" : `?year=${w.year}`}` },
    openGraph: { title, description, images: [{ url: og, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [og] },
  };
}

export default async function YearPage({ params, searchParams }: Props) {
  const { login } = await params;
  const year = parseYear((await searchParams).year);
  const r = await lookup(decodeURIComponent(login), year);

  // Not a possible GitHub username (robots.txt, wp-login.php...): a real 404.
  if (!r.ok && r.code === "invalid") notFound();
  if (!r.ok) return <LookupFailed code={r.code} message={r.message} login={login} />;
  // Counted here, in the page, so share-image and API fetches don't count.
  await Promise.all([countEvent("lookup"), r.fresh ? countEvent("lookup_new") : null, countView("profile", await headers())]);

  const w = r.wrap;
  const avatarSrc = `/api/avatar/${w.login}?y=${w.year}`;
  const pageUrl = `${SITE}/${w.login}${w.year === currentYear() ? "" : `?year=${w.year}`}`;
  const years = [];
  for (let y = currentYear(); y >= Math.max(2008, w.joinedYear) && years.length < 5; y--) years.push(y);

  return (
    <main className="mx-auto max-w-[1360px] px-6 lg:px-10">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[430px_minmax(0,1fr)] xl:gap-14">
        <div className="lg:sticky lg:top-6 lg:self-start">
          <StoryPlayer key={`${w.login}-${w.year}`} wrap={w} avatarSrc={avatarSrc} music sceneMs={7200} className="mx-auto w-full max-w-[430px] lg:w-[min(100%,calc((100vh-110px)*0.5625))]" />
          <p className="mt-3 text-center text-xs text-white/40">Tap the right side to skip, the left to go back. Hold to pause.</p>
        </div>

        <div className="min-w-0 space-y-6">
          {/* Who and when */}
          <section className="flex flex-wrap items-center gap-5 rounded-3xl border border-white/10 bg-white/[0.03] p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={avatarSrc} alt="" width={72} height={72} className="h-18 w-18 rounded-full bg-white/10" />
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-2xl font-bold tracking-tight xl:text-3xl">{w.name ?? w.login}</h1>
              <a href={`https://github.com/${w.login}`} className="text-white/50 hover:text-white" target="_blank" rel="noreferrer">
                @{w.login}
              </a>
            </div>
            <nav className="flex flex-wrap gap-2" aria-label="Year">
              {years.map((y) => (
                <Link
                  key={y}
                  href={y === currentYear() ? `/${w.login}` : `/${w.login}?year=${y}`}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                    y === w.year ? "bg-lime-300 text-[#0A0B10]" : "border border-white/10 text-white/65 hover:border-white/30 hover:text-white"
                  }`}
                  aria-current={y === w.year ? "page" : undefined}
                >
                  {y}
                </Link>
              ))}
            </nav>
          </section>

          {/* Headline numbers */}
          <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Stat label="Contributions" value={fmt(w.total)} accent />
            <Stat label="Active days" value={fmt(w.activeDays)} sub={w.days.length ? `${Math.round((w.activeDays / w.days.length) * 100)}% of days` : undefined} />
            <Stat
              label="Longest streak"
              value={`${w.longestStreak.length} ${w.longestStreak.length === 1 ? "day" : "days"}`}
              sub={w.longestStreak.start ? `${formatDate(w.longestStreak.start)} to ${formatDate(w.longestStreak.end)}` : undefined}
            />
            <Stat label="Biggest day" value={w.bestDay.count ? fmt(w.bestDay.count) : "None"} sub={w.bestDay.date ? formatDate(w.bestDay.date, true) : undefined} />
          </section>

          <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-xl font-bold">{w.year}, day by day</h2>
              <p className="text-sm text-white/50">
                {w.partial ? `Up to ${formatDate(dayIndexToDate(w, w.days.length - 1))}. ` : ""}
                Power day: <span className="text-white/80">{WEEKDAYS[w.weekdays.indexOf(Math.max(...w.weekdays))]}</span>. Busiest month:{" "}
                <span className="text-white/80">{MONTHS[w.months.indexOf(Math.max(...w.months))]}</span>.
              </p>
            </div>
            <Heatmap wrap={w} />
            <Breakdown w={w} />
          </section>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
              <h2 className="mb-5 font-display text-xl font-bold">Languages</h2>
              {w.languages.length ? (
                <ul className="space-y-4">
                  {w.languages.map((l) => (
                    <li key={l.name}>
                      <div className="mb-1.5 flex justify-between text-sm">
                        <span className="flex items-center gap-2 font-semibold">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} />
                          {l.name}
                        </span>
                        <span className="text-white/60">{Math.round(l.share * 100)}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                        <div className="h-full rounded-full" style={{ width: `${l.share * 100}%`, background: l.color }} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-white/50">No commits to public repos this year, so no languages to show.</p>
              )}
            </section>

            <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
              <h2 className="mb-5 font-display text-xl font-bold">Top repositories</h2>
              {w.repos.length ? (
                <ol className="space-y-2">
                  {w.repos.map((r, i) => (
                    <li key={r.name}>
                      <a
                        href={`https://github.com/${r.name}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-4 rounded-2xl px-3 py-2.5 transition hover:bg-white/[0.05]"
                      >
                        <span className="w-5 font-display text-lg font-bold text-white/35">{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold" title={r.name}>{r.name.split("/")[1]}</span>
                          <span className="flex min-w-0 items-center gap-3 text-xs text-white/50">
                            <span className="truncate">{r.name.split("/")[0]}</span>
                            {r.language && (
                              <span className="flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full" style={{ background: r.languageColor ?? "#9AA4B2" }} />
                                {r.language}
                              </span>
                            )}
                            {r.stars > 0 && (
                              <span className="flex items-center gap-1">
                                <IconStar size={12} className="text-amber-300" />
                                {fmt(r.stars)}
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="text-right">
                          <span className="block font-display font-bold">{fmt(r.commits)}</span>
                          <span className="text-xs text-white/45">commits</span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-white/50">No public repositories with commits this year.</p>
              )}
            </section>
          </div>

          <div className="grid grid-cols-1 gap-6">
            <section className="flex items-center gap-5 rounded-3xl border border-white/10 bg-white/[0.03] p-6">
              <PersonaBadge id={w.persona} size={104} />
              <div>
                <p className="text-sm font-semibold uppercase tracking-wider text-white/45">Shipping style</p>
                <h2 className="mt-1 font-display text-2xl font-bold">{PERSONAS[w.persona].title}</h2>
                <p className="mt-1.5 leading-relaxed text-white/60">{PERSONAS[w.persona].line}</p>
              </div>
            </section>

            <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
              <h2 className="mb-4 font-display text-xl font-bold">Share your year</h2>
              <ShareActions wrap={w} avatarSrc={avatarSrc} pageUrl={pageUrl} />
            </section>

            <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
              <h2 className="mb-4 font-display text-xl font-bold">Put it on your GitHub profile</h2>
              <ReadmeEmbed login={w.login} />
            </section>
          </div>

          <section className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-white/[0.03] p-6 md:flex-row md:items-center">
            <h2 className="shrink-0 font-display text-xl font-bold md:w-48">Look up someone else</h2>
            <div className="min-w-0 flex-1">
              <UsernameForm size="md" />
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

function Stat({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-5">
      <p className="text-sm font-semibold text-white/50">{label}</p>
      <p className={`mt-2 truncate font-display text-3xl font-bold tracking-tight ${accent ? "text-lime-300" : ""}`}>{value}</p>
      {sub && <p className="mt-1 truncate text-xs text-white/45">{sub}</p>}
    </div>
  );
}

function Breakdown({ w }: { w: Wrap }) {
  const items = [
    ["Commits", w.commits],
    ["Pull requests", w.pullRequests],
    ["Code reviews", w.reviews],
    ["Issues", w.issues],
    ["New repos", w.newRepos],
  ] as const;
  return (
    <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-white/10 pt-5 sm:grid-cols-3 lg:grid-cols-5">
      {items.map(([k, v]) => (
        <div key={k}>
          <p className="text-xs text-white/45">{k}</p>
          <p className="font-display text-lg font-bold">{fmt(v)}</p>
        </div>
      ))}
      {w.privateCount > 0 && (
        <p className="col-span-full text-xs text-white/45">
          The total includes {fmt(w.privateCount)} contributions to private repositories. We only see the count.
        </p>
      )}
    </div>
  );
}

function LookupFailed({ code, message, login }: { code: string; message: string; login: string }) {
  const title =
    code === "not_found" ? "We couldn't find that person" : code === "organization" ? "That's an organization" : code === "invalid" ? "That doesn't look like a username" : "GitHub is busy";
  return (
    <main className="mx-auto grid max-w-[1360px] grid-cols-1 gap-12 px-6 pt-10 lg:grid-cols-2 lg:px-10">
      <div>
        <p className="font-display text-sm font-bold uppercase tracking-widest text-lime-300">@{decodeURIComponent(login).slice(0, 40)}</p>
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-lg text-lg text-white/60">{message}</p>
        <div className="mt-8 max-w-xl">
          <UsernameForm autoFocus />
        </div>
      </div>
      <div className="hidden items-center justify-center lg:flex" aria-hidden="true">
        <svg width="360" height="300" viewBox="0 0 360 300" fill="none">
          <rect x="30" y="40" width="300" height="220" rx="28" stroke="rgba(255,255,255,0.14)" strokeWidth="3" />
          {Array.from({ length: 7 }).map((_, r) =>
            Array.from({ length: 11 }).map((_, c) => (
              <rect key={`${r}-${c}`} x={58 + c * 24} y={70 + r * 24} width="18" height="18" rx="5" fill={`rgba(184,242,92,${((r * 11 + c) * 37) % 9 === 0 ? 0.6 : 0.07})`} />
            )),
          )}
        </svg>
      </div>
    </main>
  );
}
