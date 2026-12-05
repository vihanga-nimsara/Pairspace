import { useEffect, useState } from "react";
import {
  Avatar,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  Icon,
  Input,
  Select,
} from "@pairspace/ui";
import type { CalBooking } from "@pairspace/shared";
import { MeetingCalendar } from "../components/MeetingCalendar";
import { formatMeeting, resolveMember, type Meeting } from "../lib/hub";
import { useCalcom, type CalcomState } from "../lib/use-calcom";
import type { Hub } from "../lib/use-hub";

function nextSlot() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(14, 0, 0, 0);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function ScheduleDialog({ hub, onClose }: { hub: Hub; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState(nextSlot());
  const [duration, setDuration] = useState(60);
  const [notes, setNotes] = useState("");
  const [actions, setActions] = useState("");
  const [attendees, setAttendees] = useState<string[]>(() =>
    hub.workspace.members.map((member) => member.id)
  );

  function submit() {
    if (!title.trim() || !when) return;
    hub.addMeeting({
      title: title.trim(),
      when,
      duration,
      notes: notes.trim(),
      attendees,
      actions: actions
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    });
    onClose();
  }

  return (
    <Dialog open onOpenChange={(value) => (value ? undefined : onClose())}>
      <DialogContent
        size="lg"
        title="Schedule meeting"
        description={`Added to ${hub.workspace.name}. Action items become tasks when you send them to the board.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" size="sm">Cancel</Button>
            </DialogClose>
            <Button size="sm" disabled={!title.trim()} onClick={submit}>Schedule</Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label className="field">
            <span className="field__label">Title</span>
            <Input
              autoFocus
              placeholder="Sprint check-in"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: 12 }}>
            <div className="field">
              <span className="field__label">When</span>
              <MeetingCalendar value={when} onChange={setWhen} />
            </div>
            <label className="field">
              <span className="field__label">Minutes</span>
              <Select
                ariaLabel="Duration"
                value={String(duration)}
                onChange={(value) => setDuration(Number(value))}
                options={[
                  { value: "30", label: "30" },
                  { value: "45", label: "45" },
                  { value: "60", label: "60" },
                  { value: "90", label: "90" },
                ]}
              />
            </label>
          </div>

          <div className="field">
            <span className="field__label">Team</span>
            <div className="meet-team" role="group" aria-label="Meeting attendees">
              {hub.workspace.members.map((member) => {
                const on = attendees.includes(member.id);
                return (
                  <button
                    key={member.id}
                    type="button"
                    className="meet-team__member"
                    data-on={on ? "true" : undefined}
                    aria-pressed={on}
                    title={member.name}
                    onClick={() =>
                      setAttendees((current) =>
                        on
                          ? current.filter((id) => id !== member.id)
                          : [...current, member.id]
                      )
                    }
                  >
                    <Avatar name={member.name} src={member.avatarUrl} size="sm" />
                    <span className="meet-team__name">{member.name.split(" ")[0]}</span>
                    {on ? <Icon name="check" size={11} /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="field">
            <span className="field__label">Notes</span>
            <textarea
              className="textarea"
              placeholder="Agenda, decisions, things to follow up…"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>

          <label className="field">
            <span className="field__label">Action items</span>
            <textarea
              className="textarea"
              style={{ minHeight: 72 }}
              placeholder={"One per line\nBook room 4.12\nSend agenda to tutor"}
              value={actions}
              onChange={(event) => setActions(event.target.value)}
            />
            <span className="field__hint">Each line becomes a checkbox. Send it to the board later in one click.</span>
          </label>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ActionInput({ onSubmit }: { onSubmit: (text: string) => void }) {
  const [text, setText] = useState("");

  function send() {
    if (!text.trim()) return;
    onSubmit(text.trim());
    setText("");
  }

  return (
    <div style={{ display: "flex", gap: 6, marginTop: 2 }}>
      <Input
        aria-label="New action item"
        placeholder="Add an action item…"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") send();
        }}
      />
      <Button size="sm" variant="secondary" disabled={!text.trim()} onClick={send}>
        Add
      </Button>
    </div>
  );
}

function MeetingCard({ meeting, hub }: { meeting: Meeting; hub: Hub }) {
  const date = formatMeeting(meeting.when);
  const upcoming = new Date(meeting.when).getTime() >= Date.now();
  const doneActions = meeting.actionItems.filter((item) => item.done).length;

  return (
    <article className="meeting">
      <div className="meeting__date">
        <span className="meeting__day">{date.day}</span>
        <span className="meeting__month">{date.month}</span>
      </div>

      <div className="meeting__body">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div className="meeting__title">{meeting.title}</div>
          <span className={`badge ${upcoming ? "badge--accent" : ""}`}>{upcoming ? "Upcoming" : "Held"}</span>
          <span className="t-caption" style={{ marginLeft: "auto" }}>
            {doneActions}/{meeting.actionItems.length} actions
          </span>
        </div>

        <div className="meeting__meta">
          {date.weekday} {date.time} · {meeting.duration} min ·{" "}
          {meeting.attendees.map((id) => resolveMember(hub.workspace.members, id)?.name.split(" ")[0] ?? id).join(", ")}
        </div>

        <div className="meeting__avatars avatar-stack" aria-label="Attendees">
          {meeting.attendees.map((id) => (
            <Avatar
              key={id}
              name={resolveMember(hub.workspace.members, id)?.name ?? id}
              src={resolveMember(hub.workspace.members, id)?.avatarUrl}
              size="sm"
            />
          ))}
        </div>

        {meeting.notes ? (
          <div className="meeting__notes-block">
            <div className="t-label">Notes</div>
            <p className="meeting__notes">{meeting.notes}</p>
          </div>
        ) : null}

        {meeting.actionItems.length ? (
          <div className="meeting__actions">
            {meeting.actionItems.map((item) => (
              <div key={item.id} className="action-row" data-done={item.done}>
                <button
                  type="button"
                  className="checklist__box"
                  aria-label={item.done ? "Mark action as open" : "Mark action as done"}
                  aria-pressed={item.done}
                  onClick={() => hub.toggleAction(meeting.id, item.id)}
                >
                  <Icon name="check" size={10} />
                </button>
                <span className="action-row__text">{item.text}</span>
                {item.taskId ? (
                  <span className="badge badge--live">
                    <Icon name="check-circle" size={11} /> On the board
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="quiet"
                    onClick={() => hub.promoteAction(meeting.id, item.id)}
                  >
                    Add to board
                  </Button>
                )}
              </div>
            ))}
          </div>
        ) : null}

        <ActionInput onSubmit={(text) => hub.addAction(meeting.id, text)} />
      </div>
    </article>
  );
}

function calUrl(value: string) {
  const raw = value.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (!raw) return "";
  if (/^cal\.com\//i.test(raw)) return `https://${raw}`;
  if (raw.includes(".")) return `https://${raw}`;
  return `https://cal.com/${raw}`;
}

function CalDialog({
  cal,
  hub,
  initialLink,
  onSaveLink,
  onClose,
}: {
  cal: CalcomState;
  hub: Hub;
  initialLink: string;
  onSaveLink: (value: string) => void;
  onClose: () => void;
}) {
  const [apiKey, setApiKey] = useState("");
  const [link, setLink] = useState(initialLink);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem("pairspace.cal.event");
      return raw ? Number(raw) : null;
    } catch {
      return null;
    }
  });

  const event = cal.eventTypes.find((item) => item.id === selected) ?? cal.eventTypes[0] ?? null;
  const fallbackUrl = calUrl(link);

  useEffect(() => {
    if (!event && cal.eventTypes[0]) setSelected(cal.eventTypes[0].id);
  }, [event, cal.eventTypes]);

  function pickEvent(id: number) {
    setSelected(id);
    try {
      localStorage.setItem("pairspace.cal.event", String(id));
    } catch {
      // storage may be unavailable
    }
  }

  async function connect() {
    setBusy(true);
    setError(null);
    const result = await cal.connect(apiKey);
    setBusy(false);
    if (!result.ok) setError(result.error ?? "Could not connect Cal.com.");
    else setApiKey("");
  }

  function addBooking(booking: CalBooking) {
    const start = new Date(booking.start);
    const end = new Date(booking.end);
    const minutes = Math.max(15, Math.round((end.getTime() - start.getTime()) / 60_000) || 30);
    const attendees = booking.attendees.map((person) => `${person.name} <${person.email}>`).join(", ");
    hub.addMeeting({
      title: booking.title,
      when: booking.start,
      duration: minutes,
      notes: `Cal.com booking${attendees ? ` · ${attendees}` : ""}${booking.meetingUrl ? ` · ${booking.meetingUrl}` : ""}`,
      actions: [],
    });
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        title="Cal.com"
        description={
          cal.connected
            ? "Connected. Upcoming bookings can be added to this project's meetings."
            : "Connect your Cal.com account to pull event types and upcoming bookings into PairSpace."
        }
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" size="sm">Close</Button>
            </DialogClose>
            {cal.connected ? (
              <Button
                variant="secondary"
                size="sm"
                loading={cal.status === "loading"}
                onClick={() => void cal.refresh()}
              >
                Refresh
              </Button>
            ) : null}
            {cal.connected && (event?.url ?? fallbackUrl) ? (
              <Button
                variant="secondary"
                size="sm"
                leading={<Icon name="external" size={13} />}
                onClick={() => window.open(event?.url ?? fallbackUrl, "_blank")}
              >
                Open booking page
              </Button>
            ) : null}
            {cal.connected ? (
              <Button variant="quiet" size="sm" onClick={() => void cal.disconnect()}>
                Disconnect
              </Button>
            ) : (
              <Button size="sm" loading={busy} disabled={!apiKey.trim()} onClick={() => void connect()}>
                Connect
              </Button>
            )}
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {cal.connected ? (
            <>
              <div className="cal-account">
                <span className="cal-account__mark"><Icon name="calendar" size={18} /></span>
                <div style={{ minWidth: 0 }}>
                  <div className="cal-account__name">
                    {cal.account?.name ?? cal.account?.username ?? "Cal.com"}
                  </div>
                  <div className="t-caption t-truncate">
                    {cal.account?.email ?? `cal.com/${cal.account?.username ?? ""}`}
                  </div>
                </div>
              </div>

              <label className="field">
                <span className="field__label">Event type</span>
                <Select
                  ariaLabel="Cal.com event type"
                  value={event ? String(event.id) : ""}
                  onChange={(value) => pickEvent(Number(value))}
                  options={
                    cal.eventTypes.length
                      ? cal.eventTypes.map((item) => ({
                          value: String(item.id),
                          label: `${item.title} · ${item.length}m`,
                        }))
                      : [{ value: "", label: "No event types found" }]
                  }
                />
              </label>

              <div className="cal-bookings">
                <div className="cal-bookings__head">
                  <span>Upcoming bookings</span>
                  <span>{cal.bookings.length}</span>
                </div>
                {cal.bookings.length ? (
                  cal.bookings.map((booking) => {
                    const added = hub.meetings.some(
                      (meeting) =>
                        meeting.title === booking.title &&
                        Math.abs(new Date(meeting.when).getTime() - Date.parse(booking.start)) < 60_000,
                    );
                    return (
                      <div key={booking.uid} className="cal-booking">
                        <div className="cal-booking__text">
                          <div className="cal-booking__title t-truncate">{booking.title}</div>
                          <div className="t-caption">
                            {new Date(booking.start).toLocaleString("en-US", {
                              weekday: "short",
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                            {booking.attendees.length
                              ? ` · ${booking.attendees.map((person) => person.name).join(", ")}`
                              : ""}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant={added ? "quiet" : "secondary"}
                          disabled={added}
                          onClick={() => addBooking(booking)}
                        >
                          {added ? "Added" : "Add to meetings"}
                        </Button>
                      </div>
                    );
                  })
                ) : (
                  <p className="t-caption" style={{ margin: 0 }}>
                    No upcoming bookings. Use the booking page, then refresh.
                  </p>
                )}
              </div>

              <p className="t-caption" style={{ margin: 0 }}>
                Cal.com runs its own reminder workflows. PairSpace only reads bookings and adds the ones
                you choose as project meetings.
              </p>
            </>
          ) : (
            <>
              <label className="field">
                <span className="field__label">Cal.com API key</span>
                <Input
                  autoFocus
                  type="password"
                  placeholder="cal_live_…"
                  value={apiKey}
                  onChange={(event) => {
                    setApiKey(event.target.value);
                    setError(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && apiKey.trim()) void connect();
                  }}
                />
              </label>
              <p className="t-caption" style={{ margin: 0 }}>
                Create a key in{" "}
                <a
                  href="https://app.cal.com/settings/developer/api-keys"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: "var(--accent-text)" }}
                >
                  Cal.com → Developer → API keys
                </a>
                . The key stays in the desktop app's main process.
              </p>

              <label className="field">
                <span className="field__label">Or just a booking link</span>
                <Input
                  placeholder="your-name or cal.com/your-name"
                  value={link}
                  onChange={(event) => setLink(event.target.value)}
                />
                <span className="field__hint">
                  Use this when you only need the public booking page; save it below.
                </span>
              </label>

              {fallbackUrl ? (
                <div className="cal-link-row">
                  <span className="t-sm t-faint t-truncate">{fallbackUrl}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      onSaveLink(link);
                      window.open(fallbackUrl, "_blank");
                    }}
                  >
                    Save & open
                  </Button>
                </div>
              ) : null}

              {error || cal.error ? (
                <p className="t-caption" style={{ margin: 0, color: "var(--error)" }}>
                  {error ?? cal.error}
                </p>
              ) : null}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MeetingsPanel({ hub }: { hub: Hub }) {
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const cal = useCalcom();
  const storageKey = `pairspace.cal.${hub.workspace.id}`;
  const [calLink, setCalLink] = useState(() => {
    try {
      return localStorage.getItem(storageKey) ?? "";
    } catch {
      return "";
    }
  });
  const bookingUrl = cal.eventTypes[0]?.url ?? calUrl(calLink);
  const upcoming = hub.meetings.filter((meeting) => new Date(meeting.when).getTime() >= Date.now());

  useEffect(() => {
    try {
      setCalLink(localStorage.getItem(storageKey) ?? "");
    } catch {
      setCalLink("");
    }
  }, [storageKey]);
  const openActions = hub.meetings.reduce(
    (sum, meeting) => sum + meeting.actionItems.filter((item) => !item.done).length,
    0,
  );

  function saveCal(value: string) {
    setCalLink(value);
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      // storage may be unavailable
    }
    setCalOpen(false);
  }

  return (
    <div className="pane">
      <div className="toolbar toolbar--bordered">
        <div className="panel-head__text">
          <div className="panel-head__title">Meetings</div>
          <div className="panel-head__sub">
            {upcoming.length} upcoming · {openActions} open action items
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          leading={<Icon name="calendar" size={13} />}
          data-smoke="cal-settings"
          onClick={() => setCalOpen(true)}
        >
          Cal.com
        </Button>
        {bookingUrl ? (
          <Button
            size="sm"
            leading={<Icon name="external" size={13} />}
            data-smoke="cal-book"
            onClick={() => window.open(bookingUrl, "_blank")}
          >
            Book a slot
          </Button>
        ) : null}
        <Button
          size="sm"
          leading={<Icon name="plus" size={14} />}
          data-smoke="schedule-meeting"
          onClick={() => setScheduleOpen(true)}
        >
          Schedule meeting
        </Button>
      </div>

      <div className="pane__scroll">
        <div className="section section--wide">
          <div className="meeting-list">
            {hub.meetings.map((meeting) => (
              <MeetingCard key={meeting.id} meeting={meeting} hub={hub} />
            ))}
          </div>

          {!hub.meetings.length ? (
            <div className="empty">
              <span className="empty__icon"><Icon name="calendar" size={18} /></span>
              <span className="empty__title">No meetings yet</span>
              <span className="empty__text">Schedule one, keep the notes here, and turn actions into tasks.</span>
            </div>
          ) : null}
        </div>
      </div>

      {scheduleOpen ? <ScheduleDialog hub={hub} onClose={() => setScheduleOpen(false)} /> : null}
      {calOpen ? (
        <CalDialog
          cal={cal}
          hub={hub}
          initialLink={calLink}
          onSaveLink={saveCal}
          onClose={() => setCalOpen(false)}
        />
      ) : null}
    </div>
  );
}
