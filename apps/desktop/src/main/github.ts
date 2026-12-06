import type {
  GithubActivity,
  GithubActivityResult,
  GithubCommitSummary,
  GithubDay,
  GithubIssueSummary,
  GithubRepoDetail,
  GithubRepoDetailResult,
  GithubRepoSummary,
} from "@pairspace/shared";
import { clearProviderToken, getGithubToken } from "./auth";

/* -----------------------------------------------------------------------------
   GitHub evidence
   The OAuth provider token stays in main. The renderer only ever receives this
   summarized payload (profile, public repos, recent commits, calendar).
----------------------------------------------------------------------------- */

const API = "https://api.github.com";
const CACHE_MS = 5 * 60 * 1000;
const DAY_MS = 86_400_000;
const CALENDAR_DAYS = 371;
const MAX_REPOS = 60;
const COMMIT_REPOS = 8;
const COMMITS_PER_REPO = 4;

type GhUser = {
  login: string;
  name: string | null;
  avatar_url: string | null;
  html_url: string;
  public_repos: number;
  followers: number;
};

type GhRepo = {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string };
  private: boolean;
  html_url: string;
  description: string | null;
  language: string | null;
  pushed_at: string | null;
  updated_at: string | null;
  stargazers_count: number;
  default_branch: string;
  archived: boolean;
  fork: boolean;
};

type GhCommit = {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author: { name: string | null; date: string } | null;
    committer: { date: string } | null;
  };
  author: { login: string; avatar_url: string } | null;
};

type GhIssue = {
  id: number;
  number: number;
  title: string;
  html_url: string;
  state: string;
  labels: ({ name?: string } | string)[];
  user: { login: string } | null;
  updated_at: string;
  pull_request?: unknown;
};

type CalendarResponse = {
  data?: {
    user: {
      contributionsCollection: {
        contributionCalendar: {
          totalContributions: number;
          weeks: { contributionDays: { date: string; contributionCount: number }[] }[];
        };
      };
    } | null;
  };
  errors?: { message?: string }[];
};

let cache: { token: string; at: number; value: GithubActivity } | null = null;
let inflight: Promise<GithubActivityResult> | null = null;
const repoCache = new Map<string, { at: number; value: GithubRepoDetail }>();

function isoDay(t: number) {
  return new Date(t).toISOString().slice(0, 10);
}

function utcStart(t: number) {
  const date = new Date(t);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function dayRange(days = CALENDAR_DAYS) {
  const end = utcStart(Date.now());
  const start = end - (days - 1) * DAY_MS;
  return { start, end };
}

function headerScope(headers: Headers) {
  return (headers.get("x-oauth-scopes") ?? "")
    .split(",")
    .map((scope) => scope.trim())
    .filter(Boolean);
}

async function github(path: string, token: string, init: RequestInit = {}) {
  return fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "PairSpace-Desktop",
      ...(init.headers ?? {}),
    },
  });
}

async function graphqlCalendar(
  login: string,
  token: string,
): Promise<{ days: GithubDay[]; total: number } | null> {
  const { start, end } = dayRange();
  const query = `query {
  user(login: ${JSON.stringify(login)}) {
    contributionsCollection(from: "${new Date(start).toISOString()}", to: "${new Date(end + DAY_MS).toISOString()}") {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

  try {
    const res = await github("/graphql", token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as CalendarResponse;
    const calendar = payload.data?.user?.contributionsCollection.contributionCalendar;
    if (!calendar) return null;

    const counts = new Map<string, number>();
    for (const week of calendar.weeks ?? []) {
      for (const day of week.contributionDays ?? []) {
        counts.set(day.date, day.contributionCount);
      }
    }

    const days: GithubDay[] = [];
    let total = 0;
    for (let t = start; t <= end; t += DAY_MS) {
      const date = isoDay(t);
      const count = counts.get(date) ?? 0;
      total += count;
      days.push({ date, count });
    }
    return { days, total };
  } catch {
    return null;
  }
}

function calendarFromCommits(commits: GithubCommitSummary[]): { days: GithubDay[]; total: number } {
  const { start, end } = dayRange();
  const counts = new Map<string, number>();
  for (const commit of commits) {
    const date = commit.date.slice(0, 10);
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }
  const days: GithubDay[] = [];
  let total = 0;
  for (let t = start; t <= end; t += DAY_MS) {
    const date = isoDay(t);
    const count = counts.get(date) ?? 0;
    total += count;
    days.push({ date, count });
  }
  return { days, total };
}

function toIssueSummary(issue: GhIssue, repo: string): GithubIssueSummary | null {
  if (issue.pull_request) return null;
  return {
    id: issue.id,
    number: issue.number,
    title: issue.title,
    repo,
    url: issue.html_url,
    labels: issue.labels
      .map((label) => (typeof label === "string" ? label : label.name ?? ""))
      .filter(Boolean)
      .slice(0, 4),
    authorLogin: issue.user?.login ?? null,
    updatedAt: issue.updated_at,
  };
}

async function repoIssues(
  repo: GithubRepoSummary,
  login: string | null,
  token: string,
): Promise<GithubIssueSummary[]> {
  const query = new URLSearchParams({
    state: "open",
    per_page: "6",
    sort: "updated",
    direction: "desc",
  });
  if (login) query.set("assignee", login);
  try {
    const res = await github(`/repos/${repo.fullName}/issues?${query.toString()}`, token);
    if (!res.ok) return [];
    const rows = (await res.json()) as GhIssue[];
    return rows
      .map((issue) => toIssueSummary(issue, repo.fullName))
      .filter((issue): issue is GithubIssueSummary => Boolean(issue));
  } catch {
    return [];
  }
}

/**
 * Open issues make better todos than commits, so prefer issues assigned to the
 * account and only fall back to any open issue in the busiest repositories.
 */
async function fetchIssues(
  repos: GithubRepoSummary[],
  login: string,
  token: string,
): Promise<GithubIssueSummary[]> {
  const assigned = await Promise.allSettled(
    repos.slice(0, 5).map((repo) => repoIssues(repo, login, token)),
  );
  let issues = assigned.flatMap((result) => (result.status === "fulfilled" ? result.value : []));

  if (!issues.length) {
    const open = await Promise.allSettled(
      repos.slice(0, 3).map((repo) => repoIssues(repo, null, token)),
    );
    issues = open.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
  }

  return issues
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 10);
}

async function fetchActivity(token: string): Promise<GithubActivityResult> {
  let userRes: Response;
  try {
    userRes = await github("/user", token);
  } catch {
    return { ok: false, error: "Could not reach GitHub. Check the connection and try again." };
  }
  if (userRes.status === 401) {
    await clearProviderToken("github");
    return { ok: false, error: "Your GitHub session expired. Sign in with GitHub again." };
  }
  if (!userRes.ok) {
    if (userRes.status === 401) await clearProviderToken("github");
    return { ok: false, error: `GitHub returned ${userRes.status}. Try again in a moment.` };
  }

  const scopes = headerScope(userRes.headers);
  const user = (await userRes.json()) as GhUser;
  const includesPrivate = scopes.includes("repo");

  let reposRes: Response | null = null;
  try {
    reposRes = await github(
      "/user/repos?per_page=100&sort=pushed&direction=desc&affiliation=owner,collaborator,organization_member",
      token,
    );
  } catch {
    reposRes = null;
  }

  let repos: GhRepo[] = [];
  if (reposRes?.ok) {
    repos = (await reposRes.json()) as GhRepo[];
  } else if (reposRes?.status === 403) {
    return { ok: false, error: "GitHub rate limit reached. Try again in a few minutes." };
  } else {
    // Fall back to the public repository list; private repos need the repo scope.
    try {
      const publicRes = await github(
        `/users/${encodeURIComponent(user.login)}/repos?per_page=100&sort=pushed&direction=desc`,
        token,
      );
      if (publicRes.ok) repos = (await publicRes.json()) as GhRepo[];
    } catch {
      repos = [];
    }
  }

  const repoSummaries: GithubRepoSummary[] = repos
    .filter((repo) => !repo.archived)
    .sort((a, b) => (b.pushed_at ?? "").localeCompare(a.pushed_at ?? ""))
    .slice(0, MAX_REPOS)
    .map((repo) => ({
      id: repo.id,
      name: repo.name,
      fullName: repo.full_name,
      owner: repo.owner.login,
      private: repo.private,
      htmlUrl: repo.html_url,
      description: repo.description,
      language: repo.language,
      pushedAt: repo.pushed_at,
      updatedAt: repo.updated_at,
      stars: repo.stargazers_count,
      defaultBranch: repo.default_branch,
    }));

  const commitSources = repoSummaries.slice(0, COMMIT_REPOS);
  const commitResults = await Promise.allSettled(
    commitSources.map(async (repo) => {
      const res = await github(
        `/repos/${repo.fullName}/commits?author=${encodeURIComponent(user.login)}&per_page=${COMMITS_PER_REPO}`,
        token,
      );
      if (!res.ok) return [] as GithubCommitSummary[];
      const rows = (await res.json()) as GhCommit[];
      return rows.map<GithubCommitSummary>((row) => ({
        sha: row.sha,
        shortSha: row.sha.slice(0, 7),
        message: row.commit.message.split("\n")[0].slice(0, 120),
        repo: repo.fullName,
        url: row.html_url,
        authorLogin: row.author?.login ?? null,
        authorAvatarUrl: row.author?.avatar_url ?? null,
        date: row.commit.committer?.date ?? row.commit.author?.date ?? new Date(0).toISOString(),
      }));
    }),
  );

  const commits: GithubCommitSummary[] = commitResults
    .flatMap((result) => (result.status === "fulfilled" ? result.value : []))
    .filter((commit) => commit.date !== new Date(0).toISOString())
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 16);

  const calendar = (await graphqlCalendar(user.login, token)) ?? calendarFromCommits(commits);
  const issues = await fetchIssues(commitSources, user.login, token);

  const activity: GithubActivity = {
    login: user.login,
    name: user.name,
    avatarUrl: user.avatar_url,
    profileUrl: user.html_url,
    publicRepos: user.public_repos,
    followers: user.followers,
    repos: repoSummaries,
    commits,
    issues,
    days: calendar.days,
    totalContributions: calendar.total,
    lastCommitAt: commits[0]?.date ?? null,
    includesPrivate,
  };

  cache = { token, at: Date.now(), value: activity };
  return { ok: true, data: activity };
}

export async function loadGithubActivity(force = false): Promise<GithubActivityResult> {
  const token = await getGithubToken();
  if (!token) {
    return { ok: false, error: "Sign in with GitHub to import your repositories and contribution calendar." };
  }
  if (!force && cache && cache.token === token && Date.now() - cache.at < CACHE_MS) {
    return { ok: true, data: cache.value };
  }
  if (inflight) return inflight;
  inflight = fetchActivity(token).finally(() => {
    inflight = null;
  });
  return inflight;
}

/* -----------------------------------------------------------------------------
   One repository, on demand (sidebar drill-down)
----------------------------------------------------------------------------- */

export async function loadRepoCommits(
  owner: string,
  name: string,
): Promise<GithubRepoDetailResult> {
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(name)) {
    return { ok: false, error: "Invalid repository name." };
  }
  const token = await getGithubToken();
  if (!token) {
    return { ok: false, error: "Sign in with GitHub to browse repository commits." };
  }

  const fullName = `${owner}/${name}`;
  const cached = repoCache.get(fullName);
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return { ok: true, data: cached.value };
  }

  let repoRes: Response;
  let commitsRes: Response;
  try {
    [repoRes, commitsRes] = await Promise.all([
      github(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`, token),
      github(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commits?per_page=20`,
        token,
      ),
    ]);
  } catch {
    return { ok: false, error: "Could not reach GitHub. Check the connection and try again." };
  }

  if (repoRes.status === 401) {
    await clearProviderToken("github");
    return { ok: false, error: "Your GitHub session expired. Sign in with GitHub again." };
  }
  if (repoRes.status === 404) {
    return { ok: false, error: "Repository not found, or your token cannot see it." };
  }
  if (repoRes.status === 403) {
    return { ok: false, error: "GitHub rate limit reached. Try again in a few minutes." };
  }
  if (!repoRes.ok) {
    return { ok: false, error: `GitHub returned ${repoRes.status}.` };
  }

  const repo = (await repoRes.json()) as GhRepo;
  let commits: GithubCommitSummary[] = [];
  if (commitsRes.ok) {
    const rows = (await commitsRes.json()) as GhCommit[];
    commits = rows.map((row) => ({
      sha: row.sha,
      shortSha: row.sha.slice(0, 7),
      message: row.commit.message.split("\n")[0].slice(0, 120),
      repo: repo.full_name,
      url: row.html_url,
      authorLogin: row.author?.login ?? null,
      authorAvatarUrl: row.author?.avatar_url ?? null,
      date: row.commit.committer?.date ?? row.commit.author?.date ?? new Date(0).toISOString(),
    }));
  }

  const detail: GithubRepoDetail = {
    id: repo.id,
    name: repo.name,
    fullName: repo.full_name,
    owner: repo.owner.login,
    private: repo.private,
    htmlUrl: repo.html_url,
    description: repo.description,
    language: repo.language,
    pushedAt: repo.pushed_at,
    updatedAt: repo.updated_at,
    stars: repo.stargazers_count,
    defaultBranch: repo.default_branch,
    commits,
  };
  repoCache.set(fullName, { at: Date.now(), value: detail });
  return { ok: true, data: detail };
}
