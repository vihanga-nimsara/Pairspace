import { useState } from "react";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Icon,
  IconTile,
} from "@pairspace/ui";
import type { GithubActivity } from "@pairspace/shared";
import { CalendarHeatmap, type CalendarDay } from "./CalendarHeatmap";
import { timeAgo } from "../lib/hub";

type GithubActivityCardProps = {
  activity: GithubActivity | null;
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
  enabled: boolean;
  sample?: boolean;
  onRefresh?: () => void;
  onConnect?: () => void;
  /** Returns how many todos were actually added. */
  onAddTasks?: (tasks: { title: string; description?: string }[]) => number;
};

function currentStreak(days: { count: number }[]) {
  let streak = 0;
  for (let i = days.length - 1; i >= 0 && days[i].count > 0; i -= 1) streak += 1;
  return streak;
}

function toCalendar(activity: GithubActivity): CalendarDay[] {
  return activity.days.map((day) => ({
    t: Date.parse(`${day.date}T00:00:00Z`),
    value: day.count,
  }));
}

export function GithubActivityCard({
  activity,
  status,
  error,
  enabled,
  sample = false,
  onRefresh,
  onConnect,
  onAddTasks,
}: GithubActivityCardProps) {
  const [added, setAdded] = useState<string | null>(null);

  if (!activity) {
    const needsGithub = status === "error" && /github/i.test(error ?? "");
    if (!enabled && !sample) {
      return (
        <div className="gh-activity gh-activity--empty">
          <IconTile variant="elevated" size="default">
            <Icon name="github" size={20} />
          </IconTile>
          <div style={{ minWidth: 0 }}>
            <div className="gh-activity__title">Import your GitHub activity</div>
            <div className="t-caption">
              Connect GitHub to see your repositories, recent commits and the contribution calendar here.
            </div>
          </div>
          {onConnect ? (
            <Button size="sm" leading={<Icon name="github" size={13} />} onClick={onConnect}>
              Connect GitHub
            </Button>
          ) : null}
        </div>
      );
    }

    if (status === "error") {
      return (
        <Alert variant={needsGithub ? "warning" : "destructive"} className="gh-alert">
          <Icon name={needsGithub ? "github" : "alert"} size={15} />
          <AlertTitle>
            {needsGithub ? "Connect GitHub to import activity" : "GitHub activity unavailable"}
          </AlertTitle>
          <AlertDescription>
            {error ?? "GitHub did not answer. Try again in a moment."}
          </AlertDescription>
          <AlertAction>
            {needsGithub && onConnect ? (
              <Button size="sm" leading={<Icon name="github" size={13} />} onClick={onConnect}>
                Connect GitHub
              </Button>
            ) : onRefresh ? (
              <Button size="sm" variant="secondary" onClick={() => void onRefresh()}>
                Try again
              </Button>
            ) : null}
          </AlertAction>
        </Alert>
      );
    }

    return (
      <div className="gh-activity gh-activity--empty">
        <IconTile variant="elevated" size="default">
          <Icon name="github" size={20} />
        </IconTile>
        <div>
          <div className="gh-activity__title">Loading GitHub evidence…</div>
          <div className="t-caption">Reading repositories, commits and the contribution calendar.</div>
        </div>
      </div>
    );
  }

  const calendar = toCalendar(activity);
  const streak = currentStreak(activity.days);
  const recentRepos = activity.repos.slice(0, 6);
  const recentCommits = activity.commits.slice(0, 6);
  const issues = activity.issues ?? [];
  const recentIssues = issues.slice(0, 6);

  const importTitles = (kind: "issues" | "commits") => {
    if (!onAddTasks) return;
    const drafts =
      kind === "issues"
        ? recentIssues.map((issue) => ({
            title: issue.title,
            description: `${issue.repo} · issue #${issue.number}${
              issue.labels.length ? ` · ${issue.labels.join(", ")}` : ""
            }`,
          }))
        : recentCommits.map((commit) => ({
            title: commit.message,
            description: `${commit.repo} · commit ${commit.shortSha}`,
          }));
    if (!drafts.length) {
      setAdded(kind === "issues" ? "No open issues to import." : "No recent commits to import.");
      return;
    }
    const count = onAddTasks(drafts);
    const noun = kind === "issues" ? "issue" : "commit";
    setAdded(
      count
        ? `${count} ${noun}${count === 1 ? "" : "s"} added to To do.`
        : `Those ${noun}s are already on the board.`,
    );
  };

  return (
    <section className="gh-activity" data-smoke="github-activity">
      <header className="gh-activity__head">
        <IconTile variant="soft" size="sm">
          <Icon name="github" size={16} />
        </IconTile>
        <div className="gh-activity__identity">
          <div className="gh-activity__title">
            @{activity.login}
            {sample ? <Badge tone="warning" style={{ marginLeft: 8 }}>Sample</Badge> : null}
          </div>
          <div className="t-caption">
            {activity.publicRepos} public repo{activity.publicRepos === 1 ? "" : "s"} · {activity.followers} follower
            {activity.followers === 1 ? "" : "s"}
            {activity.includesPrivate ? " · private access" : ""}
          </div>
        </div>
        <div className="gh-activity__actions">
          <a
            className="gh-activity__link"
            href={activity.profileUrl}
            target="_blank"
            rel="noreferrer"
          >
            View profile
            <Icon name="external" size={12} />
          </a>
          {onRefresh && !sample ? (
            <Button
              size="sm"
              variant="secondary"
              leading={<Icon name="refresh" size={13} />}
              loading={status === "loading"}
              onClick={() => void onRefresh()}
            >
              Refresh
            </Button>
          ) : null}
        </div>
      </header>

      <div className="gh-stats">
        <div className="gh-stat">
          <span className="gh-stat__value">{activity.totalContributions.toLocaleString()}</span>
          <span className="gh-stat__label">contributions</span>
        </div>
        <div className="gh-stat">
          <span className="gh-stat__value">{streak}</span>
          <span className="gh-stat__label">day streak</span>
        </div>
        <div className="gh-stat">
          <span className="gh-stat__value">{activity.repos.length}</span>
          <span className="gh-stat__label">repositories</span>
        </div>
        <div className="gh-stat">
          <span className="gh-stat__value">{timeAgo(activity.lastCommitAt)}</span>
          <span className="gh-stat__label">last commit</span>
        </div>
      </div>

      <CalendarHeatmap data={calendar} label="contributions" />

      <div className="gh-grid">
        <div className="gh-panel">
          <div className="gh-panel__head">
            <span>Repositories</span>
            <span className="gh-panel__count">{activity.repos.length}</span>
          </div>
          <div className="gh-repos">
            {recentRepos.map((repo) => (
              <a
                key={repo.id}
                className="gh-repo"
                href={repo.htmlUrl}
                target="_blank"
                rel="noreferrer"
              >
                <span className="gh-repo__top">
                  <span className="gh-repo__name">{repo.name}</span>
                  {repo.private ? <Badge>Private</Badge> : null}
                  <span className="gh-repo__when">{timeAgo(repo.pushedAt)}</span>
                </span>
                <span className="gh-repo__meta">
                  {repo.language ?? "No language"}
                  {repo.description ? ` · ${repo.description}` : ""}
                </span>
              </a>
            ))}
          </div>
        </div>

        <div className="gh-panel" data-smoke="gh-issues">
          <div className="gh-panel__head">
            <span>Open issues</span>
            <span className="gh-panel__count">{issues.length}</span>
            {onAddTasks ? (
              <Button
                size="sm"
                variant="quiet"
                data-smoke="github-add-issues"
                disabled={!recentIssues.length}
                onClick={() => importTitles("issues")}
              >
                Add as todos
              </Button>
            ) : null}
          </div>
          <div className="gh-issues">
            {recentIssues.map((issue) => (
              <a
                key={`${issue.repo}-${issue.id}`}
                className="gh-issue"
                href={issue.url}
                target="_blank"
                rel="noreferrer"
              >
                <span className="gh-issue__title">
                  <span className="gh-issue__number">#{issue.number}</span> {issue.title}
                </span>
                <span className="gh-issue__meta">
                  <span className="gh-issue__repo">{issue.repo}</span>
                  {issue.labels.length ? <span> · {issue.labels.join(", ")}</span> : null}
                  <span> · {timeAgo(issue.updatedAt)}</span>
                </span>
              </a>
            ))}
            {!recentIssues.length ? (
              <div className="gh-panel__empty">No open issues assigned to @{activity.login}.</div>
            ) : null}
          </div>
        </div>

        <div className="gh-panel">
          <div className="gh-panel__head">
            <span>Recent commits</span>
            <span className="gh-panel__count">{activity.commits.length}</span>
            {onAddTasks ? (
              <Button
                size="sm"
                variant="quiet"
                data-smoke="github-add-commits"
                disabled={!recentCommits.length}
                onClick={() => importTitles("commits")}
              >
                Add as todos
              </Button>
            ) : null}
          </div>
          <div className="gh-commits">
            {recentCommits.map((commit) => (
              <a
                key={`${commit.repo}-${commit.sha}`}
                className="gh-commit"
                href={commit.url}
                target="_blank"
                rel="noreferrer"
              >
                <span className="gh-commit__message">{commit.message}</span>
                <span className="gh-commit__meta">
                  <span className="gh-commit__repo">{commit.repo}</span>
                  <span className="gh-commit__sha">{commit.shortSha}</span>
                  <span>{timeAgo(commit.date)}</span>
                </span>
              </a>
            ))}
            {!recentCommits.length ? (
              <div className="gh-panel__empty">No commits by @{activity.login} in the recent history.</div>
            ) : null}
          </div>
        </div>
      </div>

      {added ? (
        <p className="gh-activity__added" role="status">
          {added}
        </p>
      ) : null}

      <p className="gh-activity__note">
        {activity.includesPrivate
          ? "Private repositories are included. PairSpace reads commits only; code never leaves GitHub."
          : "Public repositories only. Sign out and continue with GitHub again to grant private repository access."}
      </p>
    </section>
  );
}
