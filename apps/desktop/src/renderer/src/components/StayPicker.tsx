import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { AnimatePresence, LayoutGroup, MotionConfig, motion, useReducedMotion } from "motion/react";
import { cn, Icon } from "@pairspace/ui";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** Height of one week row, in px. The pill is drawn in the same units. */
const ROW = 52;
const ROW_PX = 52;
const ARROW_STEP: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

const pad = (value: number) => String(value).padStart(2, "0");

function dayOf(year: number, month: number, day: number) {
  return Date.UTC(year, month, day) / 86_400_000;
}

function isoOf(day: number) {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}

function localToday() {
  const date = new Date();
  return { year: date.getFullYear(), month: date.getMonth(), day: date.getDate() };
}

function shortDate(day: number) {
  const date = new Date(day * 86_400_000);
  return `${MONTHS[date.getUTCMonth()].slice(0, 3)} ${date.getUTCDate()}`;
}

function longDate(day: number) {
  const date = new Date(day * 86_400_000);
  return `${DAY_NAMES[date.getUTCDay()]}, ${shortDate(day)} ${date.getUTCFullYear()}`;
}

function parseValue(value: string | null) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return { year, month: month - 1, day };
}

export type StayPickerProps = {
  /** Selected date, as YYYY-MM-DD. */
  value: string | null;
  onChange: (next: string) => void;
  /** Earliest selectable date, as YYYY-MM-DD. Defaults to today. */
  min?: string;
  className?: string;
  /** Shown above the grid. */
  label?: string;
};

/**
 * Month calendar in the KokonutUI stay-picker language: a moving selection
 * pill, animated month pages, large touch targets and keyboard navigation.
 * Used for the project deadline. No prices or check-out step: one date.
 */
export function StayPicker({
  value,
  onChange,
  min,
  className,
  label = "Deadline",
}: StayPickerProps) {
  const selected = parseValue(value);
  const today = localToday();
  const todayDay = dayOf(today.year, today.month, today.day);
  const minDay = min ? parseValue(min) : null;
  const floor = minDay ? dayOf(minDay.year, minDay.month, minDay.day) : todayDay;

  const [view, setView] = useState(() => ({
    year: selected?.year ?? today.year,
    month: selected?.month ?? today.month,
  }));
  const [direction, setDirection] = useState(1);
  const rootRef = useRef<HTMLDivElement>(null);
  const reduceMotion = Boolean(useReducedMotion());

  const first = dayOf(view.year, view.month, 1);
  const daysIn = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
  const lead = (new Date(first * 86_400_000).getUTCDay() + 6) % 7;
  const rows = Math.ceil((lead + daysIn) / 7);

  const cells = useMemo(() => {
    const list: ({ day: number; label: number; iso: string } | null)[] = [];
    for (let i = 0; i < lead; i += 1) list.push(null);
    for (let day = 1; day <= daysIn; day += 1) {
      const stamp = first + day - 1;
      list.push({ day: stamp, label: day, iso: isoOf(stamp) });
    }
    return list;
  }, [daysIn, first, lead]);

  const selectedDay = selected
    ? dayOf(selected.year, selected.month, selected.day)
    : null;

  const go = (delta: number) => {
    setDirection(delta);
    setView(({ year, month }) => {
      const next = month + delta;
      return {
        year: year + Math.floor(next / 12),
        month: ((next % 12) + 12) % 12,
      };
    });
  };

  const choose = (day: number) => {
    if (day < floor) return;
    onChange(isoOf(day));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, day: number) => {
    if (event.key in ARROW_STEP) {
      event.preventDefault();
      const next = day + ARROW_STEP[event.key];
      const focusDay = () =>
        rootRef.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus();
      if (next < first || next >= first + daysIn) {
        go(next < first ? -1 : 1);
        requestAnimationFrame(focusDay);
      } else {
        focusDay();
      }
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(day);
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const el = document.elementFromPoint(event.clientX, event.clientY);
    const cell = el?.closest<HTMLElement>("[data-day]");
    if (!cell) return;
    const day = Number(cell.dataset.day);
    if (Number.isFinite(day)) choose(day);
  };

  const spring = reduceMotion
    ? { duration: 0 }
    : { type: "spring" as const, duration: 0.34, bounce: 0 };
  const fade = { duration: reduceMotion ? 0 : 0.18, ease: EASE_OUT };

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={cn("stay", className)}
        ref={rootRef}
        data-smoke="stay-picker"
        aria-label={label}
      >
        <div className="stay__head">
          <div className="stay__month-wrap">
            <AnimatePresence custom={direction} initial={false} mode="popLayout">
              <motion.p
                animate={{ opacity: 1, x: 0 }}
                className="stay__month"
                exit={{ opacity: 0, x: -12 * direction }}
                initial={{ opacity: 0, x: 12 * direction }}
                key={`${view.year}-${view.month}`}
                transition={fade}
              >
                {MONTHS[view.month]} {view.year}
              </motion.p>
            </AnimatePresence>
          </div>
          <div className="stay__nav">
            <button type="button" aria-label="Previous month" onClick={() => go(-1)}>
              <Icon name="chevron-left" size={14} />
            </button>
            <button type="button" aria-label="Next month" onClick={() => go(1)}>
              <Icon name="chevron-right" size={14} />
            </button>
          </div>
        </div>

        <div className="stay__weekdays" aria-hidden="true">
          {WEEKDAYS.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>

        <AnimatePresence custom={direction} initial={false} mode="popLayout">
          <motion.div
            animate={{ opacity: 1, x: 0 }}
            className="stay__page"
            exit={{ opacity: 0, x: -16 * direction }}
            initial={{ opacity: 0, x: 16 * direction }}
            key={`${view.year}-${view.month}-grid`}
            transition={fade}
          >
            <LayoutGroup id="stay-picker">
              <div
                className="stay__grid"
                role="grid"
                aria-label={label}
                style={{ height: rows * ROW_PX }}
                onPointerDown={onPointerDown}
              >
                {cells.map((cell, index) => {
                  if (!cell) return <span key={`blank-${index}`} />;
                  const disabled = cell.day < floor;
                  const picked = selectedDay === cell.day;
                  const isToday = cell.day === todayDay;
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      className="stay__day"
                      data-day={cell.day}
                      data-selected={picked ? "true" : undefined}
                      data-today={isToday ? "true" : undefined}
                      data-disabled={disabled ? "true" : undefined}
                      aria-label={longDate(cell.day)}
                      aria-pressed={picked}
                      disabled={disabled}
                      onClick={() => choose(cell.day)}
                      onKeyDown={(event) => onKeyDown(event, cell.day)}
                      style={{
                        left: `${((index % 7) / 7) * 100}%`,
                        top: Math.floor(index / 7) * ROW_PX,
                        width: `${100 / 7}%`,
                        height: ROW_PX,
                      }}
                    >
                      <span className="stay__day-face">
                        {picked ? (
                          <motion.span
                            className="stay__pill"
                            layoutId="stay-pill"
                            transition={spring}
                          />
                        ) : null}
                        <span className="stay__day-num">{cell.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          </motion.div>
        </AnimatePresence>

        <div className="stay__status" aria-live="polite">
          <Icon name="calendar" size={12} />
          <span>
            {value ? `${label} · ${longDate(selectedDay ?? todayDay)}` : `Pick a ${label.toLowerCase()}`}
          </span>
        </div>
      </div>
    </MotionConfig>
  );
}

export default StayPicker;
