import { Avatar, Badge, Icon } from "@pairspace/ui";
import type { CSSProperties } from "react";
import {
  resolveMember,
  daysUntil,
  dueLabel,
  formatDeadline,
  formatLongDate,
  type Milestone,
} from "../lib/hub";
import type { Hub } from "../lib/use-hub";

type Risk = "late" | "risk" | "on";

function milestoneRisk(milestone: Milestone, today: number): Risk {
  const start = new Date(`${milestone.start}T00:00:00`).getTime();
  const end = new Date(`${milestone.end}T23:59:59`).getTime();
  if (today > end && milestone.progress < 100) return "late";
  const elapsed = Math.min(1, Math.max(0, (today - start) / Math.max(1, end - start)));
  if (milestone.progress + 15 < elapsed * 100) return "risk";
  return "on";
}

export function TimelinePanel({ hub }: { hub: Hub }) {
  const today = new Date();
  today.setHours(9, 0, 0, 0);
  const todayMs = today.getTime();
  const deadlineMs = new Date(`${hub.workspace.deadline}T23:59:59`).getTime();

  const starts = hub.milestones.map((milestone) => new Date(`${milestone.start}T00:00:00`).getTime());
  const ends = hub.milestones.map((milestone) => new Date(`${milestone.end}T23:59:59`).getTime());
  const from = Math.min(todayMs, ...starts, deadlineMs) - 2 * 86_400_000;
  const to = Math.max(todayMs, ...ends, deadlineMs) + 2 * 86_400_000;
  const span = Math.max(1, to - from);
  const pct = (value: number) => ((value - from) / span) * 100;

  const ticks = Array.from({ length: 6 }, (_, index) => {
    const at = from + (span * index) / 5;
    return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  });

  const done = hub.tasks.filter((task) => task.column === "done").length;
  const total = Math.max(1, hub.tasks.length);
  const daysLeft = daysUntil(hub.workspace.deadline);

  const riskTasks = hub.tasks.filter((task) => task.column !== "done" && daysUntil(task.due) <= 5);
  const riskMilestones = hub.milestones
    .map((milestone) => ({ milestone, risk: milestoneRisk(milestone, todayMs) }))
    .filter((entry) => entry.risk !== "on");

  return (
    <div className="pane">
      <div className="toolbar toolbar--bordered">
        <div className="panel-head__text">
          <div className="panel-head__title">Deadline view</div>
          <div className="panel-head__sub">
            Final deadline {formatLongDate(hub.workspace.deadline)} · {daysLeft} days left
          </div>
        </div>
        <Badge tone={riskTasks.length || riskMilestones.length ? "warning" : "live"} className="badge--dot">
          {riskTasks.length + riskMilestones.length} at risk
        </Badge>
      </div>

      <div className="pane__scroll">
        <div className="section section--wide">
          <div className="deadline-card">
            <div className="deadline-card__main">
              <span className="t-label">Final deadline</span>
              <div className="deadline-card__date">{formatLongDate(hub.workspace.deadline)}</div>
              <div className="t-caption">{daysLeft} days left · {hub.workspace.subject}</div>
            </div>
            <div className="deadline-card__progress">
              <div className="deadline-card__progress-head">
                <span className="t-caption">Tasks done</span>
                <span className="t-caption t-nums">{done}/{hub.tasks.length}</span>
              </div>
              <div className="meter" style={{ height: 5 }}>
                <div className="meter__fill" style={{ width: `${(done / total) * 100}%` }} />
              </div>
            </div>
            <div className="deadline-card__risk">
              <div className="t-caption">{riskTasks.length} tasks and {riskMilestones.length} milestones need attention</div>
              <span className={`badge ${riskTasks.length || riskMilestones.length ? "badge--warn" : "badge--live"}`}>
                {riskTasks.length || riskMilestones.length ? "Behind schedule" : "On track"}
              </span>
            </div>
          </div>

          <div className="gantt">
            <div className="gantt__head">
              <span>Milestone</span>
              <div className="gantt__scale">
                {ticks.map((tick) => (
                  <span key={tick}>{tick}</span>
                ))}
              </div>
            </div>

            {hub.milestones.map((milestone) => {
              const risk = milestoneRisk(milestone, todayMs);
              const startPct = pct(new Date(`${milestone.start}T00:00:00`).getTime());
              const endPct = pct(new Date(`${milestone.end}T23:59:59`).getTime());
              const owner = resolveMember(hub.workspace.members, milestone.owner);
              return (
                <div key={milestone.id} className="gantt__row">
                  <div className="gantt__label">
                    <Avatar
                      name={owner?.name ?? milestone.owner}
                      src={owner?.avatarUrl}
                      size="sm"
                    />
                    <span className="t-truncate">{milestone.title}</span>
                  </div>
                  <div className="gantt__track">
                    <div
                      className="gantt__bar"
                      data-risk={risk === "risk"}
                      data-late={risk === "late"}
                      style={
                        {
                          left: `${startPct}%`,
                          width: `${Math.max(2, endPct - startPct)}%`,
                          "--progress": `${milestone.progress}%`,
                        } as CSSProperties
                      }
                      title={`${milestone.title} · ${milestone.progress}% complete`}
                    />
                    {todayMs >= from && todayMs <= to ? (
                      <span className="gantt__today" style={{ left: `${pct(todayMs)}%` }} title="Today" />
                    ) : null}
                  </div>
                  <div className="gantt__status">
                    <span className={`badge ${risk === "on" ? "badge--live" : risk === "risk" ? "badge--warn" : "badge--danger"}`}>
                      {milestone.progress}%
                    </span>
                  </div>
                </div>
              );
            })}

            <div className="gantt__row gantt__row--deadline">
              <div className="gantt__label">
                <Icon name="flag" size={14} style={{ color: "var(--warning)" }} />
                <span>Submission</span>
              </div>
              <div className="gantt__track">
                <span
                  className="gantt__marker"
                  style={{ left: `${pct(deadlineMs)}%` }}
                  title={formatLongDate(hub.workspace.deadline)}
                >
                  <span className="t-caption">{formatDeadline(hub.workspace.deadline)}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="gantt__legend">
            <span><i className="legend-dot" data-kind="done" /> On track</span>
            <span><i className="legend-dot" data-kind="risk" /> At risk</span>
            <span><i className="legend-dot" data-kind="late" /> Behind</span>
            <span><i className="legend-line" /> Today</span>
          </div>

          <div className="risk-card">
            <div className="risk-card__head">
              <Icon name="alert" size={14} style={{ color: "var(--warning)" }} />
              <span className="t-h4">What’s at risk</span>
              <span className="t-caption">{riskTasks.length + riskMilestones.length} items</span>
            </div>

            {riskTasks.map((task) => {
              const owner = resolveMember(hub.workspace.members, task.assignee);
              return (
                <div key={task.id} className="risk-row">
                  <span className="risk-row__title t-truncate">{task.title}</span>
                  <span className="t-caption">{owner?.name.split(" ")[0]}</span>
                  <span className={`badge ${daysUntil(task.due) < 0 ? "badge--danger" : "badge--warn"}`}>
                    {dueLabel(task.due)}
                  </span>
                </div>
              );
            })}

            {riskMilestones.map(({ milestone, risk }) => (
              <div key={milestone.id} className="risk-row">
                <span className="risk-row__title t-truncate">{milestone.title}</span>
                <span className="t-caption">{resolveMember(hub.workspace.members, milestone.owner)?.name.split(" ")[0]}</span>
                <span className={`badge ${risk === "late" ? "badge--danger" : "badge--warn"}`}>
                  {risk === "late" ? "Behind" : "Slow progress"} · {milestone.progress}%
                </span>
              </div>
            ))}

            {!riskTasks.length && !riskMilestones.length ? (
              <div className="t-sm t-faint">Nothing is at risk right now.</div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
