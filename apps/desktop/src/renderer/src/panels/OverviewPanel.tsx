import { useMemo } from "react";
import { Icon } from "@pairspace/ui";
import { AssistantWall } from "../components/AssistantWall";
import wordmark from "../assets/wordmark.png";
import { dueLabel, formatMeeting, timeAgo } from "../lib/hub";
import type { GithubActivityState } from "../lib/use-github-activity";
import type { Hub } from "../lib/use-hub";

/**
 * The Home view: a frosted project wall built from the workspace's real activity.
 * No AI provider is involved; each card is a summary of a task, commit, issue or meeting.
 */
export function OverviewPanel({ hub, github }: { hub: Hub; github: GithubActivityState }) {
  const messages = useMemo(() => {
    const done = hub.tasks.filter((task) => task.column === "done").length;
    const open = hub.tasks
      .filter((task) => task.column !== "done")
      .slice()
      .sort((a, b) => a.due.localeCompare(b.due));
    const lines: string[] = [];

    lines.push(`Project\n${hub.workspace.name}\n${done}/${hub.tasks.length} tasks done`);

    if (open[0]) {
      lines.push(`Next up\n${open[0].title}\n${dueLabel(open[0].due)}`);
    } else {
      lines.push("Next up\nNothing open\nAdd a task from the board");
    }

    const commit = github.data?.commits[0];
    if (commit) {
      lines.push(`GitHub\n${commit.message}\n${commit.repo} · ${timeAgo(commit.date)}`);
    } else {
      lines.push("GitHub\nConnect your account\nContributions → Connect GitHub");
    }

    const issue = github.data?.issues[0];
    if (issue) {
      lines.push(`Open issue\n#${issue.number} ${issue.title}\n${issue.repo} · ${timeAgo(issue.updatedAt)}`);
    } else {
      lines.push(`Repositories\n${github.data?.repos.length ?? 0} connected\nSee them in the sidebar`);
    }

    const meeting = hub.meetings
      .filter((item) => new Date(item.when).getTime() >= Date.now() - 86_400_000)
      .slice()
      .sort((a, b) => a.when.localeCompare(b.when))[0];
    if (meeting) {
      const when = formatMeeting(meeting.when);
      lines.push(`Meeting\n${meeting.title}\n${when.weekday} ${when.month} ${when.day} · ${when.time}`);
    } else {
      lines.push("Meeting\nNo meeting scheduled\nPlan one in Meetings");
    }

    const last = hub.messages[hub.messages.length - 1];
    if (last) {
      lines.push(`Feed\n${last.text}\n${last.at}`);
    } else {
      lines.push("Feed\nQuiet in the group chat\nStart the conversation");
    }

    return lines.slice(0, 6);
  }, [hub.workspace.name, hub.tasks, hub.meetings, hub.messages, github.data]);

  return (
    <div className="overview" data-smoke="overview">
      <div className="overview__wall">
        <AssistantWall
          messages={messages}
          placeholder="Hover a card to read it · click to bring it forward"
          interval={9}
          speed={1}
          background="#000000"
          glow="#ffffff"
          haze="#a3a3ab"
          glass="#5c5c64"
          cardColors={[
            "#ff3b30",
            "#ff2d55",
            "#af52de",
            "#5856d6",
            "#007aff",
            "#00a3a3",
            "#34c759",
            "#ff9500",
          ]}
          backdrop="radial-gradient(circle 780px at 82% -6%, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0) 62%), radial-gradient(circle 620px at 8% 112%, rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0) 70%), linear-gradient(180deg, #0b0b0d 0%, #050506 55%, #000000 100%)"
          accent="#101014"
          text="#f5f5f7"
          font="var(--font-ui)"
          badgeImage={wordmark}
        />
      </div>
      <div className="overview__hint">
        <Icon name="grid" size={12} />
        Project wall · live task, commit and meeting summaries
      </div>
    </div>
  );
}
