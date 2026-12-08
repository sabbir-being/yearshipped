import { dayStats, isoDay, pickPersona, type Lang, type Repo, type Wrap } from "./wrap";

export const LOGIN_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export class LookupError extends Error {
  constructor(
    public code: "not_found" | "organization" | "rate_limited" | "upstream",
    message: string,
  ) {
    super(message);
  }
}

const QUERY = /* GraphQL */ `
  query Year($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      login
      name
      avatarUrl(size: 400)
      createdAt
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        totalIssueContributions
        totalPullRequestContributions
        totalPullRequestReviewContributions
        totalRepositoryContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount } }
        }
        commitContributionsByRepository(maxRepositories: 25) {
          contributions { totalCount }
          repository {
            nameWithOwner
            isPrivate
            stargazerCount
            primaryLanguage { name color }
            languages(first: 6, orderBy: { field: SIZE, direction: DESC }) {
              edges { size node { name color } }
            }
          }
        }
      }
    }
    # Needs no token scope (organization(...) needs read:org).
    repositoryOwner(login: $login) { __typename }
  }
`;

type GqlRepo = {
  nameWithOwner: string;
  isPrivate: boolean;
  stargazerCount: number;
  primaryLanguage: { name: string; color: string | null } | null;
  languages: { edges: { size: number; node: { name: string; color: string | null } }[] };
};

type GqlUser = {
  login: string;
  name: string | null;
  avatarUrl: string;
  createdAt: string;
  contributionsCollection: {
    totalCommitContributions: number;
    totalIssueContributions: number;
    totalPullRequestContributions: number;
    totalPullRequestReviewContributions: number;
    totalRepositoryContributions: number;
    restrictedContributionsCount: number;
    contributionCalendar: {
      totalContributions: number;
      weeks: { contributionDays: { date: string; contributionCount: number }[] }[];
    };
    commitContributionsByRepository: { contributions: { totalCount: number }; repository: GqlRepo }[];
  };
};

export async function fetchWrap(login: string, year: number, token: string): Promise<Wrap> {
  const now = new Date();
  const from = `${year}-01-01T00:00:00Z`;
  const to = `${year}-12-31T23:59:59Z`;

  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      authorization: `bearer ${token}`,
      "content-type": "application/json",
      "user-agent": "yearshipped",
    },
    body: JSON.stringify({ query: QUERY, variables: { login, from, to } }),
  });

  if (res.status === 403 || res.status === 429) {
    throw new LookupError("rate_limited", "GitHub is rate limiting us right now.");
  }
  if (!res.ok) throw new LookupError("upstream", `GitHub answered ${res.status}.`);

  const body = (await res.json()) as {
    data?: { user: GqlUser | null; repositoryOwner: { __typename: string } | null };
    errors?: { type?: string; message: string }[];
  };

  const errs = (body.errors ?? []).filter((e) => e.type !== "NOT_FOUND");
  if (errs.some((e) => e.type === "RATE_LIMITED")) {
    throw new LookupError("rate_limited", "GitHub is rate limiting us right now.");
  }

  const user = body.data?.user;
  if (!user) {
    if (body.data?.repositoryOwner?.__typename === "Organization") {
      throw new LookupError("organization", "That's an organization. YearShipped is for people.");
    }
    if (errs.length) throw new LookupError("upstream", errs[0].message);
    throw new LookupError("not_found", "No GitHub user with that name.");
  }

  const cc = user.contributionsCollection;

  // Per-day counts for this year only, stopping at today.
  const todayIso = isoDay(now.getTime());
  const calendar = cc.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .filter((d) => d.date.startsWith(String(year)) && d.date <= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date));
  const firstDay = calendar[0]?.date ?? `${year}-01-01`;
  const days = calendar.map((d) => d.contributionCount);

  // Public repos only. Private repo names never leave GitHub through us.
  const publicRepos = cc.commitContributionsByRepository.filter((r) => !r.repository.isPrivate);

  const repos: Repo[] = publicRepos
    .map((r) => ({
      name: r.repository.nameWithOwner,
      commits: r.contributions.totalCount,
      stars: r.repository.stargazerCount,
      language: r.repository.primaryLanguage?.name ?? null,
      languageColor: r.repository.primaryLanguage?.color ?? null,
    }))
    .sort((a, b) => b.commits - a.commits)
    .slice(0, 5);

  // Language share: each repo's commits spread over its languages by size.
  const weights = new Map<string, { color: string; w: number }>();
  for (const r of publicRepos) {
    const edges = r.repository.languages.edges.filter((e) => !IGNORED_LANGS.has(e.node.name));
    const size = edges.reduce((s, e) => s + e.size, 0);
    if (!size) continue;
    for (const e of edges) {
      const cur = weights.get(e.node.name) ?? { color: e.node.color ?? "#9AA4B2", w: 0 };
      cur.w += r.contributions.totalCount * (e.size / size);
      weights.set(e.node.name, cur);
    }
  }
  const totalW = [...weights.values()].reduce((s, x) => s + x.w, 0);
  const languages: Lang[] = [...weights.entries()]
    .map(([name, x]) => ({ name, color: x.color, share: totalW ? x.w / totalW : 0 }))
    .filter((l) => l.share >= 0.01)
    .sort((a, b) => b.share - a.share)
    .slice(0, 6);

  const base = {
    v: 1 as const,
    login: user.login,
    name: user.name?.trim() || null,
    avatarUrl: user.avatarUrl,
    joinedYear: new Date(user.createdAt).getUTCFullYear(),
    year,
    partial: year === now.getUTCFullYear() && todayIso < `${year}-12-31`,
    generatedAt: now.toISOString(),
    total: cc.contributionCalendar.totalContributions,
    commits: cc.totalCommitContributions,
    pullRequests: cc.totalPullRequestContributions,
    reviews: cc.totalPullRequestReviewContributions,
    issues: cc.totalIssueContributions,
    newRepos: cc.totalRepositoryContributions,
    privateCount: cc.restrictedContributionsCount,
    days,
    firstDay,
    ...dayStats(days, firstDay),
    languages,
    repos,
  };

  return { ...base, persona: pickPersona(base) };
}

// Build files, not languages anyone writes their year in.
const IGNORED_LANGS = new Set(["Makefile", "Dockerfile", "Procfile", "Roff", "CMake", "Batchfile"]);
