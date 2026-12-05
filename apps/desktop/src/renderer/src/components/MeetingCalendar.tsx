import { useMemo, useState } from "react";
import { Icon } from "@pairspace/ui";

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
const TIMES = ["09:00", "11:00", "14:00", "16:00", "18:00"];

const pad = (value: number) => String(value).padStart(2, "0");

function parse(value: string) {
  const [datePart, timePart = "14:00"] = value.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  return {
    year: Number.isFinite(year) ? year : new Date().getFullYear(),
    month: Number.isFinite(month) ? month - 1 : new Date().getMonth(),
    day: Number.isFinite(day) ? day : new Date().getDate(),
    time: timePart.slice(0, 5) || "14:00",
  };
}

/**
 * A compact month calendar for scheduling a meeting.
 *
 * The day grid mirrors the KokonutUI stay picker: one rounded selection pill,
 * a month header with arrows, and time chips under the grid.
 */
export function MeetingCalendar({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const selected = parse(value);
  const [view, setView] = useState({ year: selected.year, month: selected.month });

  const first = new Date(Date.UTC(view.year, view.month, 1));
  const daysInMonth = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const today = new Date();

  const cells = useMemo(() => {
    const list: ({ day: number; date: string } | null)[] = [];
    for (let i = 0; i < lead; i += 1) list.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      list.push({
        day,
        date: `${view.year}-${pad(view.month + 1)}-${pad(day)}`,
      });
    }
    return list;
  }, [daysInMonth, lead, view.month, view.year]);

  const move = (delta: number) => {
    setView((current) => {
      const month = current.month + delta;
      return {
        year: current.year + Math.floor(month / 12),
        month: ((month % 12) + 12) % 12,
      };
    });
  };

  const chooseDay = (date: string) => {
    onChange(`${date}T${selected.time}`);
  };

  const chooseTime = (time: string) => {
    const date = `${selected.year}-${pad(selected.month + 1)}-${pad(selected.day)}`;
    onChange(`${date}T${time}`);
  };

  return (
    <div className="meet-cal">
      <div className="meet-cal__head">
        <button type="button" aria-label="Previous month" onClick={() => move(-1)}>
          <Icon name="chevron-left" size={14} />
        </button>
        <span className="meet-cal__month">
          {MONTHS[view.month]} {view.year}
        </span>
        <button type="button" aria-label="Next month" onClick={() => move(1)}>
          <Icon name="chevron-right" size={14} />
        </button>
      </div>

      <div className="meet-cal__weekdays" aria-hidden="true">
        {WEEKDAYS.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>

      <div className="meet-cal__grid" role="grid" aria-label="Meeting date">
        {cells.map((cell, index) =>
          cell ? (
            <button
              key={cell.date}
              type="button"
              className="meet-cal__day"
              data-selected={
                cell.date ===
                `${selected.year}-${pad(selected.month + 1)}-${pad(selected.day)}`
                  ? "true"
                  : undefined
              }
              data-today={
                cell.date ===
                `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
                  ? "true"
                  : undefined
              }
              onClick={() => chooseDay(cell.date)}
            >
              {cell.day}
            </button>
          ) : (
            <span key={`blank-${index}`} />
          )
        )}
      </div>

      <div className="meet-cal__times" role="group" aria-label="Meeting time">
        {TIMES.map((time) => (
          <button
            key={time}
            type="button"
            className="meet-cal__time"
            data-selected={selected.time === time ? "true" : undefined}
            onClick={() => chooseTime(time)}
          >
            {time}
          </button>
        ))}
      </div>
    </div>
  );
}

export default MeetingCalendar;
