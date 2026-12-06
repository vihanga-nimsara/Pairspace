import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  Icon,
  Input,
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from "@pairspace/ui";
import type { AuthState, GithubActivity } from "@pairspace/shared";
import {
  ACTIVITY_WEEKS,
  MEMBER_BY_ID,
  SIZE_WEIGHT,
  formatLongDate,
  resolveMember,
  timeAgo,
  type Contribution,
} from "../lib/hub";
import { sampleGithubActivity } from "../lib/github-sample";
import type { GithubActivityState } from "../lib/use-github-activity";
import { GithubActivityCard } from "../components/GithubActivityCard";
import type { Hub } from "../lib/use-hub";

const DEV_USER_ID = "00000000-0000-4000-8000-000000000000";

function GithubDialog({
  hub,
  open,
  onClose,
}: {
  hub: Hub;
  open: boolean;
  onClose: () => void;
}) {
  const [value, setValue] = useState(hub.workspace.repo ? `${hub.workspace.repo.owner}/${hub.workspace.repo.name}` : "");
  const [branch, setBranch] = useState(hub.workspace.repo?.branch ?? "main");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const raw = value
      .trim()
      .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
      .replace(/\.git$/i, "")
      .replace(/^\/+|\/+$/g, "");
    const parts = raw.split("/");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      setError("Use owner/repo, for example pairspace/mobile-app.");
      return;
    }
    hub.connectGithub({ owner: parts[0], name: parts[1], branch: branch.trim() || "main" });
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent
        title="Connect a GitHub repository"
        description="Recent commits appear as evidence in the contribution view and the report. They do not change the weighted share."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" size="sm">Cancel</Button>
            </DialogClose>
            <Button size="sm" disabled={!value.trim()} onClick={submit}>
              Connect
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label className="field">
            <span className="field__label">Repository</span>
            <Input
              autoFocus
              placeholder="pairspace/mobile-app"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
              }}
            />
            {error ? <span className="field__hint" style={{ color: "var(--error)" }}>{error}</span> : null}
          </label>
          <label className="field">
            <span className="field__label">Branch</span>
            <Input
              placeholder="main"
              value={branch}
              onChange={(event) => setBranch(event.target.value)}
            />
          </label>
          <p className="t-caption" style={{ margin: 0 }}>
            This pins the repository the report points at. Your GitHub sign-in already supplies repos and
            commits; the token stays in the desktop app’s main process.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function GithubSection({
  hub,
  activity,
  onConnect,
}: {
  hub: Hub;
  activity: GithubActivity | null;
  onConnect: () => void;
}) {
  const repo = hub.workspace.repo;
  const liveCommits =
    repo && activity
      ? activity.commits.filter(
          (commit) => commit.repo.toLowerCase() === `${repo.owner}/${repo.name}`.toLowerCase(),
        )
      : [];
  const rows = liveCommits.length
    ? liveCommits.slice(0, 4).map((commit) => ({
        id: commit.sha,
        author: commit.authorLogin ?? activity?.login ?? "GitHub",
        message: commit.message,
        sha: commit.shortSha,
        when: timeAgo(commit.date),
      }))
    : repo
      ? hub.commits.slice(0, 4).map((commit) => ({
          id: commit.id,
          author: MEMBER_BY_ID[commit.author]?.name ?? commit.author,
          message: commit.message,
          sha: commit.sha,
          when: commit.when,
        }))
      : [];
  const commitCount = liveCommits.length || repo?.commits || 0;
  const lastSync = liveCommits[0] ? timeAgo(liveCommits[0].date) : repo?.lastSync ?? "";

  return (
    <div className="github-block">
      <div className="github-card">
        <span className="github-card__mark"><Icon name="github" size={18} /></span>
        <div className="github-card__body">
          <div className="github-card__title">
            {repo ? `${repo.owner}/${repo.name}` : "Connect a GitHub repository"}
          </div>
          <div className="t-caption">
            {repo
              ? `${repo.branch} · ${commitCount} commit${commitCount === 1 ? "" : "s"} · ${lastSync}`
              : "Commits become evidence you can point at in the report."}
          </div>
        </div>
        {repo ? <Badge tone="success-light" className="badge--dot">Connected</Badge> : null}
        <Button size="sm" variant="secondary" data-smoke="github-connect" onClick={onConnect}>
          {repo ? "Change" : "Connect repository"}
        </Button>
        {repo ? (
          <Button size="sm" variant="quiet" onClick={hub.disconnectGithub}>
            Disconnect
          </Button>
        ) : null}
      </div>

      {repo && rows.length ? (
        <div className="commit-list">
          {rows.map((commit) => (
            <div key={commit.id} className="commit">
              <Avatar name={commit.author} size="sm" />
              <span className="commit__message t-truncate">{commit.message}</span>
              <span className="commit__sha">{commit.sha}</span>
              <span className="t-caption">{commit.when}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ReportDialog({
  hub,
  activity,
  onClose,
}: {
  hub: Hub;
  activity: GithubActivity | null;
  onClose: () => void;
}) {
  const generated = new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const done = hub.tasks.filter((task) => task.column === "done");
  const totalPoints = done.reduce((sum, task) => sum + SIZE_WEIGHT[task.size], 0);
  const sharedFiles = hub.files.filter((file) => file.kind !== "drive" && file.kind !== "github");

  return (
    <Dialog open onOpenChange={(value) => (value ? undefined : onClose())}>
      <DialogContent
        size="xl"
        printMode="report"
        title="Contribution report"
        description="Give this to your lecturer. Everything below is measured from the board, files, comments and meetings."
        footer={
          <>
            <span className="t-caption" style={{ marginRight: "auto" }}>
              Opens the print dialog — choose “Save as PDF”.
            </span>
            <DialogClose asChild>
              <Button variant="secondary" size="sm">Close</Button>
            </DialogClose>
            <Button size="sm" leading={<Icon name="download" size={14} />} onClick={() => window.print()}>
              Save as PDF
            </Button>
          </>
        }
      >
        <article className="report">
          <header className="report__head">
            <div>
              <div className="report__brand">PairSpace · Contribution report</div>
              <h2 className="report__title">{hub.workspace.name}</h2>
              <div className="report__subject">{hub.workspace.subject}</div>
            </div>
            <div className="report__meta">
              <div>Deadline {formatLongDate(hub.workspace.deadline)}</div>
              <div>Generated {generated}</div>
              <div>Invite code {hub.workspace.code}</div>
              {hub.workspace.repo ? (
                <div>GitHub {hub.workspace.repo.owner}/{hub.workspace.repo.name}</div>
              ) : null}
              {activity ? (
                <div>
                  GitHub @{activity.login} · {activity.totalContributions.toLocaleString()} contributions
                </div>
              ) : null}
            </div>
          </header>

          <div className="report__stats">
            <div><strong>{done.length}</strong><span>tasks completed</span></div>
            <div><strong>{totalPoints}</strong><span>weighted points</span></div>
            <div><strong>{sharedFiles.length}</strong><span>files shared</span></div>
            <div><strong>{hub.meetings.length}</strong><span>meetings held</span></div>
          </div>

          <table className="report__table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Tasks</th>
                <th>Points</th>
                <th>Files</th>
                <th>Comments</th>
                <th>Meetings</th>
                <th>Share</th>
              </tr>
            </thead>
            <tbody>
              {hub.contributions.map((row) => (
                <tr key={row.member.id}>
                  <td>{row.member.name}</td>
                  <td>{row.member.role}</td>
                  <td>{row.done}</td>
                  <td>{row.taskPoints}</td>
                  <td>{row.files}</td>
                  <td>{row.comments}</td>
                  <td>{row.attendance}</td>
                  <td>{row.share}%</td>
                </tr>
              ))}
            </tbody>
          </table>

          <footer className="report__foot">
            <p>
              Weighting: completed task size S = 1, M = 2, L = 3 points (×10); files uploaded or edited = 3;
              comments = 1; meeting attendance = 4. Share is each member’s percentage of the group total.
            </p>
            <div className="report__sign">
              <span>Signed off by</span>
              <span className="report__line" />
            </div>
          </footer>
        </article>
      </DialogContent>
    </Dialog>
  );
}

function MemberCard({ row, max }: { row: Contribution; max: Record<string, number> }) {
  const bars = [
    { label: "Tasks", value: row.taskPoints, max: max.taskPoints, suffix: " pts" },
    { label: "Files", value: row.files, max: max.files, suffix: "" },
    { label: "Comments", value: row.comments, max: max.comments, suffix: "" },
    { label: "Meetings", value: row.attendance, max: max.attendance, suffix: "" },
  ];

  return (
    <div className="contrib">
      <div className="contrib__head">
        <Avatar name={row.member.name} src={row.member.avatarUrl} />
        <div style={{ minWidth: 0 }}>
          <div className="contrib__name">{row.member.name}</div>
          <div className="contrib__role">
            {row.member.role} · {row.done} done
          </div>
        </div>
        <div className="contrib__score">
          {row.share}%
          <span className="contrib__score-sub">share</span>
        </div>
      </div>

      <div className="meter" style={{ height: 5 }}>
        <div className="meter__fill" style={{ width: `${row.share}%` }} />
      </div>

      <div className="contrib__bars">
        {bars.map((bar) => (
          <div key={bar.label}>
            <div className="contrib__bar-label">
              <span>{bar.label}</span>
              <span className="t-nums">{bar.value}{bar.suffix}</span>
            </div>
            <div className="meter" style={{ height: 3 }}>
              <div
                className="meter__fill"
                style={{ width: `${Math.min(100, (bar.value / Math.max(1, bar.max)) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ContributionsPanel({
  hub,
  auth,
  github,
}: {
  hub: Hub;
  auth: AuthState;
  github: GithubActivityState;
}) {
  const [reportOpen, setReportOpen] = useState(false);
  const [githubOpen, setGithubOpen] = useState(false);
  const devPreview = useMemo(
    () => (auth.status === "signed-in" && auth.user.id === DEV_USER_ID ? sampleGithubActivity() : null),
    [auth],
  );
  const preview = devPreview && !github.data ? devPreview : null;

  const [connectError, setConnectError] = useState<string | null>(null);

  const connectGithub = async () => {
    if (auth.status !== "signed-in") return;
    setConnectError(null);
    const result = await window.pairspace.auth.connectGithub();
    if (!result.ok) {
      setConnectError(result.error);
      return;
    }
    await github.refresh();
  };

  const addGithubTodos = (drafts: { title: string; description?: string }[]) => {
    const me = auth.status === "signed-in" ? auth.user.id : "";
    const assignee = hub.workspace.members.some((member) => member.id === me)
      ? me
      : hub.workspace.members[0]?.id ?? "";
    const due = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const existing = new Set(hub.tasks.map((task) => task.title.trim().toLowerCase()));
    let added = 0;
    for (const draft of drafts) {
      const title = draft.title.trim().slice(0, 160);
      if (!title || existing.has(title.toLowerCase())) continue;
      existing.add(title.toLowerCase());
      hub.addTask({
        title,
        description: draft.description,
        column: "todo",
        assignee,
        due,
        priority: "med",
        size: "S",
      });
      added += 1;
    }
    if (added) {
      toast.success(`${added} GitHub ${added === 1 ? "item" : "items"} added to To do`);
    }
    return added;
  };

  const done = hub.tasks.filter((task) => task.column === "done");
  const totalPoints = done.reduce((sum, task) => sum + SIZE_WEIGHT[task.size], 0);
  const sharedFiles = hub.files.filter((file) => file.kind !== "drive" && file.kind !== "github");
  const max = {
    taskPoints: Math.max(1, ...hub.contributions.map((row) => row.taskPoints)),
    files: Math.max(1, ...hub.contributions.map((row) => row.files)),
    comments: Math.max(1, ...hub.contributions.map((row) => row.comments)),
    attendance: Math.max(1, ...hub.contributions.map((row) => row.attendance)),
  };

  const values = ACTIVITY_WEEKS.map((week) => week.tasks * 3 + week.files * 2 + week.comments + week.meetings * 4);
  const peak = Math.max(...values) || 1;
  const width = 560;
  const height = 96;
  const pad = 8;
  const points = values.map((value, index) => {
    const x = pad + (index * (width - pad * 2)) / Math.max(1, values.length - 1);
    const y = height - pad - (value / peak) * (height - pad * 2);
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as const;
  });
  const line = points.map(([x, y]) => `${x},${y}`).join(" ");
  const area = `M ${points[0][0]},${height - pad} L ${points
    .map(([x, y]) => `${x},${y}`)
    .join(" L ")} L ${points[points.length - 1][0]},${height - pad} Z`;

  const recent = [
    ...hub.tasks
      .filter((task) => task.column === "done")
      .slice(-3)
      .reverse()
      .map((task) => ({
        title: task.title,
        date: "Done",
        text: `${task.assignee} closed this task · size ${task.size} · ${task.priority} priority.`,
      })),
    ...hub.files.slice(0, 2).map((file) => ({
      title: file.name,
      date: file.updated,
      text: `${file.folder} · ${file.versions.length} version${file.versions.length === 1 ? "" : "s"} · ${file.comments} comment${file.comments === 1 ? "" : "s"}.`,
    })),
    ...hub.messages
      .filter((message) => !message.system)
      .slice(-2)
      .reverse()
      .map((message) => ({
        title: resolveMember(hub.workspace.members, message.authorId)?.name ?? "Teammate",
        date: timeAgo(message.at) === "Never" ? "Today" : timeAgo(message.at),
        text: message.text.length > 130 ? `${message.text.slice(0, 130)}…` : message.text,
      })),
  ].slice(0, 6);

  return (
    <div className="pane">
      <div className="toolbar toolbar--bordered">
        <div className="panel-head__text">
          <div className="panel-head__title">Contribution tracker</div>
          <div className="panel-head__sub">Weighted by task size · S=1 · M=2 · L=3, plus files, comments and meetings</div>
        </div>
        <Button
          size="sm"
          leading={<Icon name="download" size={14} />}
          data-smoke="report-trigger"
          onClick={() => setReportOpen(true)}
        >
          Contribution report
        </Button>
      </div>

      <div className="pane__scroll">
        <div className="section section--wide">
          <div className="contrib-summary">
            <div className="stat">
              <div className="stat__value">{done.length}</div>
              <div className="stat__label">Tasks completed</div>
            </div>
            <div className="stat">
              <div className="stat__value">{totalPoints}</div>
              <div className="stat__label">Weighted points</div>
            </div>
            <div className="stat">
              <div className="stat__value">{sharedFiles.length}</div>
              <div className="stat__label">Files shared</div>
            </div>
            <div className="stat">
              <div className="stat__value">{hub.meetings.length}</div>
              <div className="stat__label">Meetings held</div>
            </div>
          </div>

          <div className="chart-card">
            <div className="chart-card__head">
              <div>
                <div className="t-h4">Recent activity</div>
                <div className="t-caption">The last moves from the board, files and project feed</div>
              </div>
            </div>
            <Timeline className="contrib-timeline">
              {recent.map((event, index) => (
                <TimelineItem key={`${event.title}-${index}`} step={index + 1}>
                  <TimelineIndicator />
                  <TimelineSeparator />
                  <TimelineHeader>
                    <TimelineDate>{event.date}</TimelineDate>
                    <TimelineTitle>{event.title}</TimelineTitle>
                  </TimelineHeader>
                  <TimelineContent>{event.text}</TimelineContent>
                </TimelineItem>
              ))}
            </Timeline>
          </div>

          <GithubActivityCard
            activity={github.data ?? preview}
            status={github.status}
            error={github.error ?? connectError}
            enabled={github.enabled}
            sample={Boolean(preview)}
            onRefresh={github.enabled ? github.refresh : undefined}
            onConnect={auth.status === "signed-in" ? connectGithub : undefined}
            onAddTasks={addGithubTodos}
          />

          <GithubSection
            hub={hub}
            activity={github.data ?? preview}
            onConnect={() => setGithubOpen(true)}
          />

          <div className="chart-card">
            <div className="chart-card__head">
              <div>
                <div className="t-h4">Activity over time</div>
                <div className="t-caption">Weekly weighted activity across the group</div>
              </div>
              <div className="chart-legend">
                <span className="chart-legend__dot" /> activity
              </div>
            </div>
            <svg className="chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Weekly activity chart">
              <defs>
                <linearGradient id="contrib-gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#a2bcff" stopOpacity="0.30" />
                  <stop offset="100%" stopColor="#a2bcff" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75].map((fraction) => (
                <line
                  key={fraction}
                  className="chart__grid"
                  x1={0}
                  x2={width}
                  y1={Math.round(height * fraction)}
                  y2={Math.round(height * fraction)}
                />
              ))}
              <path className="chart__area" d={area} />
              <polyline className="chart__line" points={line} />
            </svg>
            <div className="chart__labels">
              {ACTIVITY_WEEKS.map((week) => (
                <span key={week.label}>{week.label}</span>
              ))}
            </div>
          </div>

          <div className="contrib-list">
            {hub.contributions.map((row) => (
              <MemberCard key={row.member.id} row={row} max={max} />
            ))}
          </div>

          <p className="t-caption" style={{ margin: 0 }}>
            Contribution is measured from this project’s own records. Editing a file version counts once; deleting
            work removes it from the total.
          </p>
        </div>
      </div>

      {reportOpen ? (
        <ReportDialog
          hub={hub}
          activity={github.data ?? preview}
          onClose={() => setReportOpen(false)}
        />
      ) : null}
      <GithubDialog
        key={hub.workspace.repo ? `${hub.workspace.repo.owner}/${hub.workspace.repo.name}` : "none"}
        hub={hub}
        open={githubOpen}
        onClose={() => setGithubOpen(false)}
      />
    </div>
  );
}
