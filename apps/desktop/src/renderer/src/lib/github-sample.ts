import type { GithubActivity, GithubCommitSummary, GithubDay, GithubRepoSummary } from "@pairspace/shared";

const DAY_MS = 86_400_000;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function isoDay(t: number) {
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * Deterministic preview used by the local dev admin. Real data always comes
 * from the GitHub API in main; this never replaces a signed-in account.
 */
export function sampleGithubActivity(): GithubActivity {
  const rand = mulberry32(20_260_823);
  const end = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
  const days: GithubDay[] = [];
  let momentum = 0;
  let total = 0;

  for (let i = 370; i >= 0; i -= 1) {
    const t = end - i * DAY_MS;
    const weekday = new Date(t).getUTCDay();
    const weekend = weekday === 0 || weekday === 6;
    momentum += (rand() - 0.5) * 0.9;
    momentum = Math.max(-1.4, Math.min(1.8, momentum));
    const base = (weekend ? 0.9 : 3.4) + momentum * (weekend ? 0.7 : 2.1);
    const quiet = rand() > (weekend ? 0.45 : 0.86);
    const count = quiet ? 0 : Math.max(0, Math.round(base + rand() * 5));
    total += count;
    days.push({ date: isoDay(t), count });
  }

  // End on a small active streak so the preview reads like real work.
  const tail = [4, 3, 2];
  for (let i = 0; i < tail.length; i += 1) {
    const index = days.length - 1 - i;
    total += tail[i] - days[index].count;
    days[index] = { ...days[index], count: tail[i] };
  }

  const now = Date.now();
  const repos: GithubRepoSummary[] = [
    {
      id: 1,
      name: "pairspace-desktop",
      fullName: "vihanga/pairspace-desktop",
      owner: "vihanga",
      private: false,
      htmlUrl: "https://github.com/",
      description: "Group project hub for the semester assignment.",
      language: "TypeScript",
      pushedAt: new Date(now - 2 * 3_600_000).toISOString(),
      updatedAt: new Date(now - 2 * 3_600_000).toISOString(),
      stars: 12,
      defaultBranch: "main",
    },
    {
      id: 2,
      name: "mobile-app",
      fullName: "vihanga/mobile-app",
      owner: "vihanga",
      private: true,
      htmlUrl: "https://github.com/",
      description: "React Native client for the group assignment.",
      language: "TypeScript",
      pushedAt: new Date(now - 1 * DAY_MS).toISOString(),
      updatedAt: new Date(now - 1 * DAY_MS).toISOString(),
      stars: 4,
      defaultBranch: "main",
    },
    {
      id: 3,
      name: "design-system",
      fullName: "vihanga/design-system",
      owner: "vihanga",
      private: false,
      htmlUrl: "https://github.com/",
      description: "Shared tokens and components.",
      language: "CSS",
      pushedAt: new Date(now - 4 * DAY_MS).toISOString(),
      updatedAt: new Date(now - 4 * DAY_MS).toISOString(),
      stars: 7,
      defaultBranch: "main",
    },
    {
      id: 4,
      name: "report-data",
      fullName: "vihanga/report-data",
      owner: "vihanga",
      private: false,
      htmlUrl: "https://github.com/",
      description: "Scripts that build the contribution report.",
      language: "Python",
      pushedAt: new Date(now - 9 * DAY_MS).toISOString(),
      updatedAt: new Date(now - 9 * DAY_MS).toISOString(),
      stars: 2,
      defaultBranch: "main",
    },
  ];

  const commits: GithubCommitSummary[] = [
    ["a1b2c3d", "Wire the contribution heatmap to GitHub", "vihanga/pairspace-desktop", 2],
    ["9f8e7d6", "Add recurring meeting notes", "vihanga/pairspace-desktop", 5],
    ["4c5d6e7", "Polish the board drag states", "vihanga/mobile-app", 26],
    ["7a8b9c0", "Extract the report table component", "vihanga/design-system", 51],
    ["2d3e4f5", "Fix invite code validation", "vihanga/pairspace-desktop", 74],
    ["8e9f0a1", "Document the contribution weights", "vihanga/report-data", 96],
  ].map(([sha, message, repo, hoursAgo]) => ({
    sha: sha as string,
    shortSha: sha as string,
    message: message as string,
    repo: repo as string,
    url: "https://github.com/",
    authorLogin: "vihanga",
    authorAvatarUrl: null,
    date: new Date(now - (hoursAgo as number) * 3_600_000).toISOString(),
  }));

  const issues = [
    ["Bug: board drag ghosts on Windows", "vihanga/pairspace-desktop", 42, ["bug", "ui"], 3],
    ["Add keyboard navigation to the file list", "vihanga/pairspace-desktop", 47, ["enhancement"], 20],
    ["Report totals differ after a version edit", "vihanga/report-data", 19, ["bug"], 45],
    ["Dark mode contrast on status pills", "vihanga/design-system", 12, ["design"], 70],
  ].map(([title, repo, number, labels, hoursAgo]) => ({
    id: number as number,
    number: number as number,
    title: title as string,
    repo: repo as string,
    url: "https://github.com/",
    labels: labels as string[],
    authorLogin: "vihanga",
    updatedAt: new Date(now - (hoursAgo as number) * 3_600_000).toISOString(),
  }));

  return {
    login: "vihanga",
    name: "Vihanga Nimsara",
    avatarUrl: null,
    profileUrl: "https://github.com/",
    publicRepos: 24,
    followers: 18,
    repos,
    commits,
    issues,
    days,
    totalContributions: total,
    lastCommitAt: commits[0].date,
    includesPrivate: true,
  };
}
