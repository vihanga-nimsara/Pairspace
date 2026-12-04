import * as React from "react";
import { Icon } from "@pairspace/ui";

export type TimelineAccent = "sky" | "violet" | "amber" | "emerald" | "rose";

export type TimelineItem = {
  id: string;
  title: string;
  /** Person leading the work. */
  owner?: string;
  /** Zero-based start week inside the range. */
  start: number;
  /** Length of the bar in weeks. */
  duration: number;
  /** Completion from 0 to 100. */
  progress?: number;
  accent?: TimelineAccent;
  /** Renders a diamond at the end of the bar. */
  milestone?: boolean;
  /** Short status label shown in the detail panel. */
  status?: string;
};

type Zoom = "weeks" | "months";

export type ProjectTimelineProps = {
  items: TimelineItem[];
  title?: string;
  description?: string;
  /** Number of weeks in the range. */
  weeks?: number;
  /** ISO date of the first day of the range. */
  startDate?: string;
  /** ISO date highlighted with a vertical marker. */
  today?: string;
  defaultZoom?: Zoom;
  onSelect?: (item: TimelineItem) => void;
};

const ZOOM_OPTIONS: { id: Zoom; label: string }[] = [
  { id: "weeks", label: "Weeks" },
  { id: "months", label: "Months" },
];

const TONES = ["sky", "violet", "amber", "emerald", "rose"] as const;

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function toneFor(name: string): string {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) % 9973;
  }
  return TONES[hash % TONES.length];
}

function parseDate(value: string): Date {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return new Date(2026, 0, 5);
  return date;
}

function addWeeks(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + amount * 7);
  return next;
}

function addDays(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

export function ProjectTimeline({
  items,
  title = "Project timeline",
  description = "Every workstream across the quarter, from kickoff to release.",
  weeks = 12,
  startDate = "2026-01-05",
  today,
  defaultZoom = "weeks",
  onSelect,
}: ProjectTimelineProps) {
  const [zoom, setZoom] = React.useState<Zoom>(defaultZoom);
  const [selectedId, setSelectedId] = React.useState<string | null>(items[0]?.id ?? null);
  const barRefs = React.useRef(new Map<string, HTMLButtonElement>());

  const span = Math.max(4, weeks);
  const base = React.useMemo(() => parseDate(startDate), [startDate]);

  const dayFormatter = React.useMemo(
    () => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }),
    [],
  );
  const monthFormatter = React.useMemo(
    () => new Intl.DateTimeFormat("en-US", { month: "short" }),
    [],
  );
  const longFormatter = React.useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    [],
  );

  const cells = React.useMemo(
    () =>
      Array.from({ length: span }, (_, index) => {
        const date = addWeeks(base, index);
        const previous = index > 0 ? addWeeks(base, index - 1) : null;
        return {
          index,
          day: dayFormatter.format(date),
          month: monthFormatter.format(date),
          monthStart: !previous || previous.getMonth() !== date.getMonth(),
        };
      }),
    [base, span, dayFormatter, monthFormatter],
  );

  const activeId =
    selectedId && items.some((item) => item.id === selectedId)
      ? selectedId
      : (items[0]?.id ?? null);
  const active = items.find((item) => item.id === activeId) ?? null;

  const overall = React.useMemo(() => {
    if (!items.length) return 0;
    const weight = items.reduce((total, item) => total + Math.max(1, item.duration), 0);
    const weighted = items.reduce(
      (total, item) =>
        total +
        Math.max(0, Math.min(100, item.progress ?? 0)) * Math.max(1, item.duration),
      0,
    );
    return weight === 0 ? 0 : Math.round(weighted / weight);
  }, [items]);

  const todayOffset = React.useMemo(() => {
    if (!today) return null;
    const offset =
      (parseDate(today).getTime() - base.getTime()) / (7 * 24 * 60 * 60 * 1000);
    if (offset < 0 || offset > span) return null;
    return offset;
  }, [today, base, span]);

  const rangeLabel = (item: TimelineItem) => {
    const clampedStart = Math.max(0, Math.min(item.start, span - 1));
    const clampedDuration = Math.max(
      1,
      Math.min(Math.max(1, item.duration), span - clampedStart),
    );
    const start = addWeeks(base, clampedStart);
    const end = addDays(addWeeks(base, clampedStart + clampedDuration), -1);
    return `${longFormatter.format(start)} – ${longFormatter.format(end)}`;
  };

  const select = (item: TimelineItem) => {
    setSelectedId(item.id);
    onSelect?.(item);
  };

  const moveSelection = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    item: TimelineItem,
  ) => {
    const keys = ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();

    const index = items.findIndex((entry) => entry.id === item.id);
    let target: TimelineItem | undefined;
    if (event.key === "Home") target = items[0];
    else if (event.key === "End") target = items[items.length - 1];
    else {
      const offset = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1;
      target = items[(index + offset + items.length) % items.length];
    }
    if (target) {
      select(target);
      barRefs.current.get(target.id)?.focus();
    }
  };

  const handleZoomKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    current: Zoom,
  ) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    setZoom(current === "weeks" ? "months" : "weeks");
  };

  const minWidth = 170 + span * (zoom === "weeks" ? 58 : 36);

  return (
    <div className="tl">
      <header className="tl__head">
        <div className="tl__heading">
          <span className="tl__mark">
            <Icon name="calendar" size={14} />
          </span>
          <div className="tl__heading-text">
            <h3 className="tl__title">{title}</h3>
            <p className="tl__desc">{description}</p>
          </div>
        </div>

        <div className="tl__side">
          <div className="tl__overall">
            <span className="tl__overall-value">
              <Icon name="chart" size={13} />
              {overall}%
            </span>
            <span className="tl__overall-label">Overall progress</span>
          </div>

          <div className="seg tl__zoom" role="radiogroup" aria-label="Timeline zoom">
            {ZOOM_OPTIONS.map((option) => {
              const selected = zoom === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  className="seg__item"
                  onClick={() => setZoom(option.id)}
                  onKeyDown={(event) => handleZoomKeyDown(event, option.id)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className="tl__scroll">
        <div className="tl__grid" style={{ minWidth }}>
          <div className="tl__labels">
            <div className="tl__corner">Workstream</div>
            {items.map((item) => (
              <div key={item.id} className="tl__label">
                <div className="tl__label-title">
                  <span className="tl__dot" data-accent={item.accent ?? "sky"} />
                  <span className="t-truncate">{item.title}</span>
                  {item.milestone ? <span className="tl__diamond" aria-hidden="true" /> : null}
                </div>
                {item.owner ? (
                  <div className="tl__owner">
                    <span className="tl__avatar" data-tone={toneFor(item.owner)}>
                      {initials(item.owner)}
                    </span>
                    <span className="t-truncate">{item.owner}</span>
                  </div>
                ) : null}
              </div>
            ))}
          </div>

          <div className="tl__track">
            <div
              className="tl__ticks"
              style={{ gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` }}
            >
              {cells.map((cell) => (
                <div key={cell.index} className="tl__tick">
                  <span className="t-truncate">
                    {zoom === "weeks" ? cell.day : cell.monthStart ? cell.month : ""}
                  </span>
                </div>
              ))}
            </div>

            <div className="tl__rows">
              <div
                className="tl__gridlines"
                style={{ gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` }}
                aria-hidden="true"
              >
                {cells.map((cell) => (
                  <div key={cell.index} />
                ))}
              </div>

              {items.map((item) => {
                const clampedStart = Math.max(0, Math.min(item.start, span - 1));
                const clampedDuration = Math.max(
                  1,
                  Math.min(Math.max(1, item.duration), span - clampedStart),
                );
                const left = (clampedStart / span) * 100;
                const width = (clampedDuration / span) * 100;
                const progress = Math.max(0, Math.min(100, item.progress ?? 0));
                const selected = activeId === item.id;
                return (
                  <div key={item.id} className="tl__row">
                    <button
                      ref={(element) => {
                        if (element) barRefs.current.set(item.id, element);
                        else barRefs.current.delete(item.id);
                      }}
                      type="button"
                      tabIndex={selected ? 0 : -1}
                      aria-pressed={selected}
                      aria-label={`${item.title}, ${rangeLabel(item)}, ${progress}% complete`}
                      className="tl__bar"
                      data-accent={item.accent ?? "sky"}
                      data-selected={selected}
                      onClick={() => select(item)}
                      onFocus={() => setSelectedId(item.id)}
                      onKeyDown={(event) => moveSelection(event, item)}
                      style={{
                        left: `calc(${left}% + 2px)`,
                        width: `calc(${width}% - 4px)`,
                        minWidth: 44,
                      }}
                    >
                      <span className="tl__fill" style={{ width: `${progress}%` }} aria-hidden="true" />
                      <span className="tl__bar-title t-truncate">{item.title}</span>
                      {item.milestone ? <span className="tl__bar-diamond" aria-hidden="true" /> : null}
                    </button>
                  </div>
                );
              })}

              {todayOffset !== null ? (
                <div
                  className="tl__today"
                  style={{ left: `${(todayOffset / span) * 100}%` }}
                  aria-hidden="true"
                >
                  <span>Today</span>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {!items.length ? (
        <p className="tl__empty">No workstreams in this range.</p>
      ) : null}

      {active ? (
        <div key={active.id} className="tl__detail">
          <div className="tl__detail-head">
            <span className="tl__dot" data-accent={active.accent ?? "sky"} />
            <h4 className="tl__detail-title">{active.title}</h4>
            {active.milestone ? <span className="tl__pill tl__pill--milestone">Milestone</span> : null}
            <span className="tl__pill">{active.status ?? "In progress"}</span>
          </div>

          <div className="tl__facts">
            <div className="tl__fact">
              <Icon name="users" size={13} />
              {active.owner ? (
                <span className="tl__fact-owner">
                  <span className="tl__avatar" data-tone={toneFor(active.owner)}>
                    {initials(active.owner)}
                  </span>
                  {active.owner}
                </span>
              ) : (
                <span className="tl__muted">Unassigned</span>
              )}
            </div>
            <div className="tl__fact">
              <Icon name="calendar" size={13} />
              {rangeLabel(active)}
            </div>
            <div className="tl__fact">
              <Icon name="clock" size={13} />
              {Math.max(1, active.duration)} {active.duration === 1 ? "week" : "weeks"}
            </div>
          </div>

          <div className="tl__progress">
            <div className="tl__progress-head">
              <span className="tl__muted">Progress</span>
              <span className="tl__progress-value">
                {Math.max(0, Math.min(100, active.progress ?? 0))}%
                {Math.max(0, Math.min(100, active.progress ?? 0)) >= 100 ? (
                  <Icon name="check" size={12} />
                ) : null}
              </span>
            </div>
            <div
              className="meter"
              role="progressbar"
              aria-label={`${active.title} progress`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.max(0, Math.min(100, active.progress ?? 0))}
            >
              <div
                className="meter__fill"
                data-accent={active.accent ?? "sky"}
                style={{ width: `${Math.max(0, Math.min(100, active.progress ?? 0))}%` }}
              />
            </div>
          </div>
        </div>
      ) : null}

      <p className="sr-only" aria-live="polite">
        {active
          ? `${active.title}, ${rangeLabel(active)}, ${Math.max(
              0,
              Math.min(100, active.progress ?? 0),
            )}% complete.`
          : ""}
      </p>
    </div>
  );
}
