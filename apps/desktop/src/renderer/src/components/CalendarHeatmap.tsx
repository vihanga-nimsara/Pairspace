import { useEffect, useMemo, useRef, useState } from "react";

export type CalendarDay = { t: number; value: number };

const DAY_MS = 86_400_000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_FMT = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const DAY_FMT = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function weekStart(t: number) {
  return t - new Date(t).getUTCDay() * DAY_MS;
}

function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
}

function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduce(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return reduce;
}

export type CalendarHeatmapProps = {
  data: CalendarDay[];
  label?: string;
  /** Preferred cell size in px; it shrinks to fit the container. */
  cell?: number;
  className?: string;
};

export function CalendarHeatmap({ data, label = "contributions", cell = 12, className }: CalendarHeatmapProps) {
  const reduce = usePrefersReducedMotion();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const [hovered, setHovered] = useState<CalendarDay | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<number, CalendarDay>();
    for (const day of data) map.set(day.t, day);
    return map;
  }, [data]);

  const weeks = useMemo(() => {
    if (!data.length) return [] as (CalendarDay | null)[][];
    const first = weekStart(data[0].t);
    const last = weekStart(data[data.length - 1].t);
    const columns: (CalendarDay | null)[][] = [];
    for (let w = first; w <= last; w += 7 * DAY_MS) {
      const column: (CalendarDay | null)[] = [];
      for (let d = 0; d < 7; d += 1) {
        const t = w + d * DAY_MS;
        column.push(
          byDay.get(t) ??
            (t >= data[0].t && t <= data[data.length - 1].t ? { t, value: 0 } : null),
        );
      }
      columns.push(column);
    }
    return columns;
  }, [data, byDay]);

  const max = useMemo(() => Math.max(1, ...data.map((day) => day.value)), [data]);
  const total = useMemo(() => data.reduce((sum, day) => sum + day.value, 0), [data]);

  const streaks = useMemo(() => {
    let longest = 0;
    let run = 0;
    for (const day of data) {
      run = day.value > 0 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    let current = 0;
    for (let i = data.length - 1; i >= 0 && data[i].value > 0; i -= 1) current += 1;
    return { longest, current };
  }, [data]);

  const LABEL_W = 30;
  const MONTH_H = 16;
  const available = Math.max(120, width - LABEL_W - 8);
  const size = Math.max(6, Math.min(cell, Math.floor(available / Math.max(weeks.length, 1)) - 2));
  const gapped = size + 2;

  const gridW = weeks.length * gapped;
  const gridH = 7 * gapped;
  const w = LABEL_W + gridW;
  const h = MONTH_H + gridH;

  const bucket = (value: number) =>
    value <= 0 ? 0 : Math.min(4, Math.ceil((value / max) * 4));

  const monthMarks = useMemo(() => {
    const marks: { x: number; label: string }[] = [];
    let lastMonth = -1;
    weeks.forEach((column, index) => {
      const day = column.find(Boolean);
      if (!day) return;
      const month = new Date(day.t).getUTCMonth();
      if (month === lastMonth) return;
      lastMonth = month;
      const x = LABEL_W + index * gapped;
      if (marks.length && x - marks[marks.length - 1].x < 28) return;
      marks.push({ x, label: MONTH_FMT.format(day.t) });
    });
    return marks;
  }, [weeks, gapped]);

  const ready = width > 0 && data.length > 0;

  return (
    <div className={className ? `heatmap ${className}` : "heatmap"} ref={wrapRef}>
      <div className="heatmap__head">
        <div>
          <p className="heatmap__total">
            {total.toLocaleString()} {label}
          </p>
          <p className="heatmap__streak">
            {streaks.current} day current streak · {streaks.longest} day longest
          </p>
        </div>
        <div className="heatmap__legend" aria-hidden="true">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((step) => (
            <i key={step} style={{ background: `var(--heat-${step})` }} />
          ))}
          <span>More</span>
        </div>
      </div>

      <div className="heatmap__scroll">
        {ready ? (
          <svg
            width={w}
            height={h}
            viewBox={`0 0 ${w} ${h}`}
            className="heatmap__svg"
            role="img"
            aria-label={`${total.toLocaleString()} ${label} over the last year. Longest streak ${streaks.longest} days.`}
            onPointerLeave={() => setHovered(null)}
          >
            <g>
              {monthMarks.map((mark) => (
                <text
                  key={`${mark.x}-${mark.label}`}
                  className="heatmap__month"
                  x={mark.x}
                  y={11}
                >
                  {mark.label}
                </text>
              ))}
              {[1, 3, 5].map((row) => (
                <text
                  key={row}
                  className="heatmap__weekday"
                  x={0}
                  y={MONTH_H + row * gapped + size / 2}
                  dominantBaseline="middle"
                >
                  {WEEKDAYS[row]}
                </text>
              ))}
            </g>

            {weeks.map((column, col) =>
              column.map((day, row) => {
                if (!day) return null;
                const step = bucket(day.value);
                const active = hovered?.t === day.t;
                return (
                  <rect
                    key={day.t}
                    className="heatmap__cell"
                    x={LABEL_W + col * gapped}
                    y={MONTH_H + row * gapped}
                    width={size}
                    height={size}
                    rx={Math.max(1.5, size * 0.22)}
                    fill={`var(--heat-${step})`}
                    stroke={active ? "currentColor" : "transparent"}
                    strokeWidth={1.25}
                    onPointerEnter={() => setHovered(day)}
                    style={
                      reduce
                        ? undefined
                        : {
                            animationDelay: `${Math.min((col * 7 + row) * 0.9, 300)}ms`,
                          }
                    }
                  />
                );
              }),
            )}
          </svg>
        ) : null}
      </div>

      <p className="heatmap__hover" aria-live="polite">
        {hovered
          ? `${hovered.value === 0 ? "No" : hovered.value} ${label} on ${DAY_FMT.format(hovered.t)}`
          : "\u00a0"}
      </p>
    </div>
  );
}
