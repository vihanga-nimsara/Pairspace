import { useEffect, useRef, useState } from "react";
import { cn } from "../utils";
import { Icon } from "../icons";

const pad = (value: number) => String(value).padStart(2, "0");

export type TimePickerProps = {
  /** `HH:mm`, or null for empty. */
  value: string | null;
  onValueChange: (value: string | null) => void;
  /** Minute interval, 1–30. */
  minuteStep?: number;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
};

function parse(value: string | null) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value ?? "");
  if (!match) return null;
  const hour = Math.min(23, Math.max(0, Number(match[1])));
  const minute = Math.min(59, Math.max(0, Number(match[2])));
  return { hour, minute };
}

/**
 * ReUI time-picker behaviour in the PairSpace kit: a trigger, two scrollable
 * columns and Now/Clear/OK. The value is the same `HH:mm` string a native time
 * input uses, so it drops into the existing meeting date.
 */
export function TimePicker({
  value,
  onValueChange,
  minuteStep = 5,
  disabled = false,
  placeholder = "Select time",
  className,
}: TimePickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const columnsRef = useRef<HTMLDivElement>(null);
  const selected = parse(value);
  const step = Math.max(1, Math.min(30, Math.round(minuteStep)));

  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  const minutes: number[] = [];
  for (let minute = 0; minute < 60; minute += step) minutes.push(minute);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      columnsRef.current
        ?.querySelector<HTMLElement>('[data-selected="true"]')
        ?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const choose = (hour: number, minute: number) => {
    onValueChange(`${pad(hour)}:${pad(minute)}`);
  };

  return (
    <div className={cn("time-picker", className)} ref={rootRef}>
      <button
        type="button"
        className="time-picker__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <Icon name="clock" size={13} />
        <span>{value || placeholder}</span>
      </button>

      {open ? (
        <div className="time-picker__panel" role="dialog" aria-label="Choose time">
          <div className="time-picker__columns" ref={columnsRef}>
            <div className="time-picker__col" role="listbox" aria-label="Hour">
              {hours.map((hour) => (
                <button
                  key={hour}
                  type="button"
                  role="option"
                  aria-selected={selected?.hour === hour}
                  data-selected={selected?.hour === hour ? "true" : undefined}
                  className="time-picker__option"
                  onClick={() => choose(hour, selected?.minute ?? 0)}
                >
                  {pad(hour)}
                </button>
              ))}
            </div>
            <div className="time-picker__col" role="listbox" aria-label="Minute">
              {minutes.map((minute) => (
                <button
                  key={minute}
                  type="button"
                  role="option"
                  aria-selected={selected?.minute === minute}
                  data-selected={selected?.minute === minute ? "true" : undefined}
                  className="time-picker__option"
                  onClick={() => choose(selected?.hour ?? 9, minute)}
                >
                  {pad(minute)}
                </button>
              ))}
            </div>
          </div>
          <div className="time-picker__footer">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const minute = Math.round(now.getMinutes() / step) * step;
                onValueChange(`${pad(now.getHours())}:${pad(minute % 60)}`);
              }}
            >
              Now
            </button>
            <button
              type="button"
              onClick={() => {
                onValueChange(null);
                setOpen(false);
              }}
            >
              Clear
            </button>
            <button type="button" className="time-picker__ok" onClick={() => setOpen(false)}>
              OK
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
