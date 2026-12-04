import { useState } from "react";
import {
  Avatar,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  Icon,
  IconButton,
  Input,
  Select,
} from "@pairspace/ui";
import {
  COLUMNS,
  resolveMember,
  SIZE_WEIGHT,
  daysUntil,
  dueLabel,
  type ColumnId,
  type Task,
} from "../lib/hub";
import type { Hub } from "../lib/use-hub";

type Filter = "all" | "mine" | "risk";

const PRIORITY_LABEL: Record<Task["priority"], string> = {
  high: "High",
  med: "Medium",
  low: "Low",
};

function NewTaskDialog({
  open,
  column,
  hub,
  onClose,
}: {
  open: boolean;
  column: ColumnId;
  hub: Hub;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignee, setAssignee] = useState(hub.workspace.members[0].id);
  const [due, setDue] = useState(new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10));
  const [priority, setPriority] = useState<Task["priority"]>("med");
  const [size, setSize] = useState<Task["size"]>("M");
  const [target, setTarget] = useState<ColumnId>(column);

  function submit() {
    if (!title.trim()) return;
    hub.addTask({
      title: title.trim(),
      description: description.trim(),
      column: target,
      assignee,
      due,
      priority,
      size,
    });
    setTitle("");
    setDescription("");
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(value) => (value ? undefined : onClose())}>
      <DialogContent
        title="New task"
        description={`Added to ${hub.workspace.name}. Size decides its contribution weight.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" size="sm">Cancel</Button>
            </DialogClose>
            <Button size="sm" disabled={!title.trim()} onClick={submit}>Add task</Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label className="field">
            <span className="field__label">Task</span>
            <Input
              autoFocus
              placeholder="What needs doing?"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
              }}
            />
          </label>

          <label className="field">
            <span className="field__label">Description</span>
            <textarea
              className="textarea"
              rows={3}
              placeholder="Add context, links or acceptance notes…"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <label className="field">
              <span className="field__label">Assignee</span>
              <Select
                ariaLabel="Assignee"
                value={assignee}
                onChange={setAssignee}
                options={hub.workspace.members.map((member) => ({ value: member.id, label: member.name }))}
              />
            </label>
            <label className="field">
              <span className="field__label">Due date</span>
              <Input type="date" value={due} onChange={(event) => setDue(event.target.value)} />
            </label>
            <label className="field">
              <span className="field__label">Column</span>
              <Select
                ariaLabel="Column"
                value={target}
                onChange={(value) => setTarget(value as ColumnId)}
                options={COLUMNS.map((item) => ({ value: item.id, label: item.label }))}
              />
            </label>
            <label className="field">
              <span className="field__label">Priority</span>
              <Select
                ariaLabel="Priority"
                value={priority}
                onChange={(value) => setPriority(value as Task["priority"])}
                options={[
                  { value: "high", label: "High" },
                  { value: "med", label: "Medium" },
                  { value: "low", label: "Low" },
                ]}
              />
            </label>
          </div>

          <div className="field">
            <span className="field__label">Size</span>
            <div className="seg" style={{ alignSelf: "flex-start" }}>
              {(["S", "M", "L"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className="seg__item"
                  aria-pressed={size === value}
                  onClick={() => setSize(value)}
                >
                  {value} · {SIZE_WEIGHT[value]} pt{SIZE_WEIGHT[value] === 1 ? "" : "s"}
                </button>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function BoardPanel({ hub }: { hub: Hub }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [dragging, setDragging] = useState<string | null>(null);
  const [hover, setHover] = useState<ColumnId | null>(null);
  const [dialogColumn, setDialogColumn] = useState<ColumnId | null>(null);

  const tasks = hub.tasks.filter((task) => {
    if (filter === "mine") return task.assignee === "vihanga";
    if (filter === "risk") return task.column !== "done" && daysUntil(task.due) <= 5;
    return true;
  });

  const doneCount = hub.tasks.filter((task) => task.column === "done").length;
  const riskCount = hub.tasks.filter((task) => task.column !== "done" && daysUntil(task.due) <= 5).length;

  return (
    <div className="pane">
      <div className="toolbar toolbar--bordered">
        <div className="panel-head__text">
          <div className="panel-head__title">Task board</div>
          <div className="panel-head__sub">
            {hub.tasks.length} tasks · {doneCount} done · {riskCount} at risk
          </div>
        </div>
        <div className="seg" role="group" aria-label="Filter tasks">
          {([
            ["all", "All"],
            ["mine", "Mine"],
            ["risk", "At risk"],
          ] as [Filter, string][]).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className="seg__item"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <Button size="sm" leading={<Icon name="plus" size={14} />} data-smoke="new-task" onClick={() => setDialogColumn("todo")}>
          New task
        </Button>
      </div>

      <div className="board-scroll">
        <div className="board">
          {COLUMNS.map((column) => {
            const columnTasks = tasks.filter((task) => task.column === column.id);
            return (
              <section
                key={column.id}
                className="column"
                data-status={column.id}
                data-over={hover === column.id && dragging !== null}
                onDragOver={(event) => {
                  event.preventDefault();
                  setHover(column.id);
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHover(null);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const id = event.dataTransfer.getData("text/plain") || dragging;
                  if (id) hub.moveTask(id, column.id);
                  setDragging(null);
                  setHover(null);
                }}
              >
                <header className="column__head">
                  <span className="column__title">{column.label}</span>
                  <span className="column__count">{columnTasks.length}</span>
                  <IconButton
                    label={`Add task to ${column.label}`}
                    size="sm"
                    className="column__add"
                    onClick={() => setDialogColumn(column.id)}
                  >
                    <Icon name="plus" size={14} />
                  </IconButton>
                </header>

                <div className="column__list">
                  {columnTasks.map((task) => {
                    const member = resolveMember(hub.workspace.members, task.assignee);
                    const checked = task.checklist.filter((item) => item.done).length;
                    const days = daysUntil(task.due);
                    return (
                      <article
                        key={task.id}
                        className="task"
                        data-status={task.column}
                        data-dragging={dragging === task.id}
                        data-done={task.column === "done"}
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData("text/plain", task.id);
                          event.dataTransfer.effectAllowed = "move";
                          setDragging(task.id);
                        }}
                        onDragEnd={() => {
                          setDragging(null);
                          setHover(null);
                        }}
                      >
                        {task.column === "done" ? (
                          <div className="task__done">
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked="true"
                              aria-label={`Mark "${task.title}" as not done`}
                              title="Mark as not done"
                              className="done-check"
                              onClick={() => hub.moveTask(task.id, "todo")}
                            >
                              <svg viewBox="0 0 16 16" aria-hidden="true">
                                <path d="M3.4 8.4l3.1 3.1 6.1-7" />
                              </svg>
                            </button>
                            <div className="task__title task__title--done">{task.title}</div>
                          </div>
                        ) : (
                          <div className="task__title">{task.title}</div>
                        )}
                        {task.description ? (
                          <p className="task__desc">{task.description}</p>
                        ) : null}

                        <div className="task__meta">
                          <span className={`prio prio--${task.priority === "med" ? "med" : task.priority}`}>
                            <Icon name="flag" size={11} />
                            {PRIORITY_LABEL[task.priority]}
                          </span>
                          <span className="badge badge--size" data-size={task.size} title={`Size ${task.size}`}>{task.size}</span>
                          {task.checklist.length ? (
                            <span className="t-caption">
                              {checked}/{task.checklist.length}
                            </span>
                          ) : null}
                        </div>

                        {task.checklist.length ? (
                          <div className="meter" aria-hidden="true" style={{ height: 3 }}>
                            <div
                              className="meter__fill"
                              style={{ width: `${(checked / task.checklist.length) * 100}%` }}
                            />
                          </div>
                        ) : null}

                        <footer className="task__foot">
                          <Avatar
                            name={member?.name ?? "Unassigned"}
                            src={member?.avatarUrl}
                            size="sm"
                          />
                          <span>{member?.name.split(" ")[0] ?? "Unassigned"}</span>
                          {task.column === "done" ? (
                            <span className="task__due" data-complete="true" title={`Completed · due ${task.due}`}>
                              <Icon name="check-circle" size={11} />
                              Done
                            </span>
                          ) : (
                            <span
                              className="task__due"
                              data-late={days < 0}
                              data-soon={days >= 0 && days <= 5}
                              title={`Due ${task.due}`}
                            >
                              <Icon name="clock" size={11} />
                              {days < 0 ? `${Math.abs(days)}d late` : dueLabel(task.due).split(" · ")[0]}
                            </span>
                          )}
                        </footer>
                      </article>
                    );
                  })}

                  {!columnTasks.length ? (
                    <div className="column__empty">
                      {filter === "all" ? "Drop a task here" : "Nothing matches"}
                    </div>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      <NewTaskDialog
        key={dialogColumn ?? "closed"}
        open={dialogColumn !== null}
        column={dialogColumn ?? "todo"}
        hub={hub}
        onClose={() => setDialogColumn(null)}
      />
    </div>
  );
}
