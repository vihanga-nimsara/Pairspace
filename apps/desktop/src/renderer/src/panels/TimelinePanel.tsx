import {
  ProjectTimeline,
  type TimelineAccent,
  type TimelineItem,
} from "../components/ProjectTimeline";
import { formatLongDate, resolveMember } from "../lib/hub";
import type { Hub } from "../lib/use-hub";

const ACCENTS: TimelineAccent[] = ["sky", "violet", "amber", "emerald", "rose"];
const WEEK = 7 * 24 * 60 * 60 * 1000;

const COLUMN_PROGRESS: Record<string, number> = {
  todo: 0,
  doing: 45,
  progress: 45,
  review: 80,
  done: 100,
};

const COLUMN_LABEL: Record<string, string> = {
  todo: "To do",
  doing: "In progress",
  progress: "In progress",
  review: "In review",
  done: "Complete",
};

function riskLabel(progress: number, start: string, end: string): string {
  const from = new Date(`${start}T00:00:00`).getTime();
  const to = new Date(`${end}T23:59:59`).getTime();
  const now = Date.now();

  if (progress >= 100) return "Complete";
  if (now > to) return "Behind";
  const elapsed = Math.min(1, Math.max(0, (now - from) / Math.max(1, to - from)));
  return progress + 15 < elapsed * 100 ? "At risk" : "On track";
}

/** Milestones when the workspace has them, otherwise the dated tasks. */
function buildItems(hub: Hub, base: Date) {
  if (hub.milestones.length) {
    return hub.milestones.map((milestone, index) => {
      const from = new Date(`${milestone.start}T00:00:00`).getTime();
      const to = new Date(`${milestone.end}T23:59:59`).getTime();
      const owner = resolveMember(hub.workspace.members, milestone.owner);
      return {
        id: milestone.id,
        title: milestone.title,
        owner: owner?.name ?? milestone.owner,
        start: Math.max(0, Math.floor((from - base.getTime()) / WEEK)),
        duration: Math.max(1, Math.ceil((to - from) / WEEK)),
        progress: milestone.progress,
        accent: ACCENTS[index % ACCENTS.length],
        milestone: true,
        status: riskLabel(milestone.progress, milestone.start, milestone.end),
      } satisfies TimelineItem;
    });
  }

  return hub.tasks
    .filter((task) => Boolean(task.due))
    .sort((a, b) => a.due.localeCompare(b.due))
    .map((task, index) => {
      const due = new Date(`${task.due}T23:59:59`).getTime();
      const owner = resolveMember(hub.workspace.members, task.assignee);
      const checked = task.checklist.filter((item) => item.done).length;
      const progress = task.checklist.length
        ? Math.round((checked / task.checklist.length) * 100)
        : (COLUMN_PROGRESS[task.column] ?? 0);
      const span = task.size === "L" ? 2 : 1;
      return {
        id: task.id,
        title: task.title,
        owner: owner?.name ?? task.assignee,
        start: Math.max(0, Math.floor((due - span * WEEK - base.getTime()) / WEEK)),
        duration: span,
        progress,
        accent:
          task.priority === "high"
            ? "rose"
            : task.priority === "low"
              ? "sky"
              : ACCENTS[index % ACCENTS.length],
        milestone: task.column === "review",
        status: COLUMN_LABEL[task.column] ?? "In progress",
      } satisfies TimelineItem;
    });
}

export function TimelinePanel({ hub }: { hub: Hub }) {
  const today = new Date().toISOString().slice(0, 10);
  const now = Date.now();

  const dueTimes = hub.milestones.length
    ? hub.milestones.map((milestone) => new Date(`${milestone.start}T00:00:00`).getTime())
    : hub.tasks
        .filter((task) => Boolean(task.due))
        .map((task) => new Date(`${task.due}T00:00:00`).getTime() - 2 * WEEK);

  const base = new Date(
    (dueTimes.length ? Math.min(...dueTimes) : now) - 3 * 24 * 60 * 60 * 1000,
  );
  base.setHours(0, 0, 0, 0);

  const endTimes = hub.milestones.length
    ? hub.milestones.map((milestone) => new Date(`${milestone.end}T23:59:59`).getTime())
    : hub.tasks
        .filter((task) => Boolean(task.due))
        .map((task) => new Date(`${task.due}T23:59:59`).getTime());

  const spanWeeks = Math.ceil(
    ((endTimes.length ? Math.max(...endTimes, now) : now + 6 * WEEK) - base.getTime()) / WEEK,
  );

  const items = buildItems(hub, base);

  return (
    <div className="pane">
      <div className="pane__scroll">
        <ProjectTimeline
          items={items}
          title="Project timeline"
          description={`${hub.workspace.subject} · deadline ${formatLongDate(hub.workspace.deadline)}`}
          weeks={Math.min(26, Math.max(4, spanWeeks + 1))}
          startDate={base.toISOString().slice(0, 10)}
          today={today}
          defaultZoom="weeks"
        />
      </div>
    </div>
  );
}
