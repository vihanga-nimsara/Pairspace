import { Fragment, useMemo } from "react";
import { motion } from "motion/react";
import { Icon } from "@pairspace/ui";
import { KineticMarquee } from "../components/KineticMarquee";
import { dueLabel, formatMeeting, timeAgo } from "../lib/hub";
import type { GithubActivityState } from "../lib/use-github-activity";
import type { Hub } from "../lib/use-hub";

const HERO_WORDS = "Your project, in motion".split(" ");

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

  const cards = useMemo(() => {
    const base = messages.map((line) => {
      const [label, title, detail] = line.split("\n");
      return { label, title, detail };
    });

    const open = hub.tasks
      .filter((task) => task.column !== "done")
      .slice()
      .sort((a, b) => a.due.localeCompare(b.due));

    const taskCards = open.slice(1).map((task) => ({
      label:
        task.column === "progress"
          ? "In progress"
          : task.column === "review"
            ? "In review"
            : "Task",
      title: task.title,
      detail: `${task.assignee} · ${dueLabel(task.due)}`,
    }));

    const feedCards = hub.messages
      .slice(-6, -1)
      .reverse()
      .map((message) => ({ label: "Feed", title: message.text, detail: message.at }));

    const fileCards = hub.files.slice(0, 8).map((file) => ({
      label: "File",
      title: file.name,
      detail: `${file.folder} · ${file.size}`,
    }));

    return [...base, ...taskCards, ...feedCards, ...fileCards].slice(0, 28);
  }, [messages, hub.tasks, hub.messages, hub.files]);

  return (
    <div className="overview" data-smoke="overview">
      <header className="overview__hero">
        <h1 className="overview__title">
          {HERO_WORDS.map((word, index) => (
            <Fragment key={`${word}-${index}`}>
              <motion.span
                className="overview__word"
                initial={{ opacity: 0, filter: "blur(7px)", y: 14 }}
                whileInView={{ opacity: 1, filter: "blur(0px)", y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.42, delay: index * 0.07, ease: "easeOut" }}
              >
                {word}
              </motion.span>
              {index < HERO_WORDS.length - 1 ? " " : null}
            </Fragment>
          ))}
        </h1>
        <motion.p
          className="overview__sub"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.38 }}
        >
          Live tasks, GitHub commits, meetings and the group feed — stacked and always moving.
        </motion.p>
      </header>

      <div className="overview__wall">
        <KineticMarquee items={cards} />
      </div>

      <div className="overview__hint">
        <Icon name="grid" size={12} />
        Project wall · live task, commit and meeting summaries
      </div>
    </div>
  );
}
