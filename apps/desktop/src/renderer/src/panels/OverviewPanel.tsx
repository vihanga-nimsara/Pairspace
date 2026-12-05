import { useMemo } from "react";
import { Icon } from "@pairspace/ui";
import {
  KineticTestimonials,
  type KineticTestimonial,
} from "../components/KineticTestimonials";
import { dueLabel, formatMeeting, resolveMember, timeAgo } from "../lib/hub";
import type { GithubActivityState } from "../lib/use-github-activity";
import type { Hub } from "../lib/use-hub";

/**
 * The Home view: a kinetic wall of project voices.
 *
 * Each card is a real summary of a teammate, task, commit, meeting or file —
 * no AI provider and no placeholder testimonials.
 */
export function OverviewPanel({ hub, github }: { hub: Hub; github: GithubActivityState }) {
  const testimonials = useMemo<KineticTestimonial[]>(() => {
    const items: KineticTestimonial[] = [];

    for (const member of hub.workspace.members) {
      const message = [...hub.messages]
        .reverse()
        .find((item) => item.authorId === member.id && !item.system);
      const task = hub.tasks.find(
        (item) => item.assignee === member.name && item.column !== "done"
      );

      items.push({
        name: member.name,
        handle: member.role || "Team member",
        review:
          message?.text?.trim() ||
          (task
            ? `Currently working on “${task.title}”.`
            : "No updates yet — say hello in the project chat."),
        avatar: member.avatarUrl,
        initials: member.initials,
        hue: member.hue,
      });
    }

    const done = hub.tasks.filter((task) => task.column === "done").length;
    const total = hub.tasks.length;
    items.push({
      name: "Project board",
      handle: "Sprint status",
      review: total
        ? `${done} of ${total} tasks complete. ${total - done} still moving across the board.`
        : "No tasks yet — add the first one from the board.",
      initials: "PB",
      hue: "#3b5cf6",
    });

    const columnLabel = (column: string) =>
      column === "progress" ? "In progress" : column === "review" ? "In review" : "To do";

    for (const task of hub.tasks.filter((item) => item.column !== "done")) {
      const member = resolveMember(hub.workspace.members, task.assignee);
      items.push({
        name: task.title,
        handle: `${columnLabel(task.column)} · ${dueLabel(task.due)}`,
        review:
          task.description?.trim() ||
          `${task.assignee} is on it. ${task.priority === "high" ? "High" : task.priority === "med" ? "Medium" : "Low"} priority, size ${task.size}.`,
        avatar: member?.avatarUrl,
        initials: member?.initials ?? task.assignee.slice(0, 2).toUpperCase(),
        hue: member?.hue ?? "#3b5cf6",
      });
    }

    for (const message of hub.messages.slice(-6).reverse()) {
      const member = resolveMember(hub.workspace.members, message.authorId);
      items.push({
        name: member?.name ?? "Teammate",
        handle: "Project feed",
        review: message.text,
        avatar: member?.avatarUrl,
        initials: member?.initials ?? "TM",
        hue: member?.hue ?? "#8b5cf6",
      });
    }

    for (const file of hub.files.slice(0, 7)) {
      items.push({
        name: file.name,
        handle: `${file.folder} · ${file.size}`,
        review: `Updated by ${file.owner} · ${file.versions.length} version${file.versions.length === 1 ? "" : "s"} · ${file.comments} comment${file.comments === 1 ? "" : "s"}.`,
        initials: "FL",
        hue: "#10b981",
      });
    }

    const commit = github.data?.commits[0];
    items.push({
      name: "GitHub",
      handle: commit ? commit.repo : "Code activity",
      review: commit
        ? `${commit.message} · ${timeAgo(commit.date)}`
        : "Connect GitHub in Contributions to bring commits and issues into the overview.",
      initials: "GH",
      hue: "#24292f",
    });

    const meeting = hub.meetings
      .filter((item) => new Date(item.when).getTime() >= Date.now() - 86_400_000)
      .slice()
      .sort((a, b) => a.when.localeCompare(b.when))[0];

    if (meeting) {
      const when = formatMeeting(meeting.when);
      items.push({
        name: meeting.title,
        handle: "Next meeting",
        review: `${when.weekday} ${when.month} ${when.day} at ${when.time}. ${meeting.notes}`.trim(),
        initials: "MT",
        hue: "#f59e0b",
      });
    } else {
      items.push({
        name: "Meetings",
        handle: "Team calendar",
        review:
          "No meeting scheduled. Plan one in Meetings so everyone has the same deadline.",
        initials: "MT",
        hue: "#f59e0b",
      });
    }

    const file = hub.files[0];
    if (!file) {
      items.push({
        name: "Files",
        handle: "Shared drive",
        review: "Share the first document, design or link in Files.",
        initials: "FL",
        hue: "#10b981",
      });
    }

    return items.slice(0, 32);
  }, [
    hub.workspace.members,
    hub.messages,
    hub.tasks,
    hub.meetings,
    hub.files,
    github.data,
  ]);

  return (
    <div className="overview" data-smoke="overview">
      <div className="overview__wall">
        <KineticTestimonials testimonials={testimonials} speed={1} />
      </div>
      <div className="overview__hint">
        <Icon name="message" size={12} />
        Project voices · live updates from the board, GitHub, meetings and files
      </div>
    </div>
  );
}
