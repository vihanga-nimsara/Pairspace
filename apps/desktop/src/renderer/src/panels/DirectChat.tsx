import { useEffect, useRef, useState } from "react";
import {
  Avatar,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  Icon,
  Input,
  InputBar,
} from "@pairspace/ui";
import { timeAgo } from "../lib/hub";
import type { DirectChatState } from "../lib/use-direct-chat";

function ConnectDialog({
  chat,
  open,
  onClose,
}: {
  chat: DirectChatState;
  open: boolean;
  onClose: () => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(null);
    setBusy(true);
    const result = await chat.connect(value);
    setBusy(false);
    if (result.ok) {
      setValue("");
      onClose();
    } else {
      setError(result.error ?? "Could not connect.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent
        title="Connect by ID"
        description="Ask the other person for their PairSpace ID (Profile → Share your ID)."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" size="sm">Cancel</Button>
            </DialogClose>
            <Button
              size="sm"
              loading={busy}
              disabled={!value.trim()}
              onClick={() => void submit()}
            >
              Connect
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label className="field">
            <span className="field__label">Their ID</span>
            <Input
              autoFocus
              placeholder="zagan-1234 or @zagan-1234"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") void submit();
              }}
            />
          </label>
          <p className="t-caption" style={{ margin: 0 }}>
            Your own ID is <strong>@{chat.me?.handle ?? "—"}</strong>. IDs are unique and safe to share.
          </p>
          {error ? (
            <p className="t-caption" style={{ margin: 0, color: "var(--error)" }}>{error}</p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function messageTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DirectChat({
  chat,
  enterToSend,
}: {
  chat: DirectChatState;
  enterToSend: boolean;
}) {
  const [connectOpen, setConnectOpen] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chat.activeId) void chat.markRead();
  }, [chat.activeId, chat.markRead]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.messages.length, chat.activeId]);

  // Switching conversation starts with an empty composer.
  useEffect(() => {
    setDraft("");
    setSendError(null);
  }, [chat.activeId]);

  if (!chat.enabled) {
    return (
      <div className="dm dm--empty">
        <div className="dm__welcome">
          <span className="dm__welcome-icon"><Icon name="message" size={20} /></span>
          <h3>Direct messages need a live account</h3>
          <p>
            Sign in with a real Supabase account to get your own ID and chat privately with teammates.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="dm" data-smoke="direct-chat">
      <aside className="dm__rail">
        <div className="dm__me">
          <Avatar name={chat.me?.name ?? "You"} src={chat.me?.avatarUrl} size="sm" />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="dm__name t-truncate">{chat.me?.name ?? "You"}</div>
            <div className="dm__handle t-truncate">@{chat.me?.handle ?? "—"}</div>
          </div>
          <Button
            size="sm"
            variant="quiet"
            onClick={() => void navigator.clipboard.writeText(`@${chat.me?.handle ?? ""}`)}
          >
            Copy ID
          </Button>
        </div>

        <Button
          size="sm"
          variant="secondary"
          block
          leading={<Icon name="plus" size={13} />}
          data-smoke="dm-connect"
          onClick={() => setConnectOpen(true)}
        >
          Connect by ID
        </Button>

        <div className="dm__threads">
          {chat.threads.map((thread) => (
            <button
              key={thread.id}
              type="button"
              className="dm-thread"
              data-active={thread.id === chat.activeId}
              onClick={() => {
                chat.setActiveId(thread.id);
                setSendError(null);
              }}
            >
              <Avatar name={thread.other.name} src={thread.other.avatarUrl} size="sm" />
              <span className="dm-thread__text">
                <span className="dm__name t-truncate">{thread.other.name}</span>
                <span className="dm__handle t-truncate">@{thread.other.handle}</span>
              </span>
              <span className="dm-thread__time">
                {thread.unreadCount ? <span className="dm-thread__unread">{thread.unreadCount}</span> : null}
                {timeAgo(thread.lastMessageAt)}
              </span>
            </button>
          ))}
          {!chat.threads.length ? (
            <div className="dm__empty">No conversations yet. Connect with an ID to start one.</div>
          ) : null}
        </div>
      </aside>

      <section className="dm__main">
        {chat.active ? (
          <>
            <header className="dm__head">
              <Avatar name={chat.active.other.name} src={chat.active.other.avatarUrl} size="sm" />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="dm__name t-truncate">{chat.active.other.name}</div>
                <div className="dm__handle t-truncate">
                  <span
                    className="dm__presence"
                    data-online={chat.online.has(chat.active.other.id)}
                    aria-hidden="true"
                  />
                  {chat.typingId === chat.active.other.id
                    ? "typing…"
                    : chat.online.has(chat.active.other.id)
                      ? "online"
                      : "offline"}
                  {chat.active.other.bio ? ` · ${chat.active.other.bio}` : ""}
                </div>
              </div>
              {!chat.connected ? <span className="dm__reconnect">Reconnecting…</span> : null}
            </header>

            <div className="dm__scroll" ref={scrollRef}>
              {chat.messages.map((message) => {
                const own = message.authorId === chat.me?.id;
                return (
                  <div
                    key={message.id}
                    className="dm-msg"
                    data-own={own}
                    data-failed={own && message.status === "failed"}
                  >
                    {!own ? (
                      <Avatar
                        name={chat.active?.other.name ?? "Member"}
                        src={chat.active?.other.avatarUrl}
                        size="sm"
                      />
                    ) : null}
                    <div className="dm-msg__body">
                      <div className="dm-msg__meta">
                        {own ? "You" : chat.active?.other.name} · {messageTime(message.createdAt)}
                        {own ? (
                          message.status === "failed" ? (
                            <button
                              type="button"
                              className="dm-msg__retry"
                              onClick={() => void chat.retry(message.id)}
                            >
                              <Icon name="alert" size={10} /> Failed · Retry
                            </button>
                          ) : message.status === "sending" ? (
                            <span className="dm-msg__state" aria-label="Sending">
                              <Icon name="clock" size={10} /> sending…
                            </span>
                          ) : (
                            <span
                              className="dm-msg__ticks"
                              title={message.readAt ? "Read" : "Delivered"}
                              aria-label={message.readAt ? "Read" : "Delivered"}
                            >
                              <Icon name="check" size={11} />
                              {message.readAt ? <Icon name="check" size={11} /> : null}
                            </span>
                          )
                        ) : null}
                      </div>
                      <div className="dm-msg__text">{message.body}</div>
                    </div>
                    {own ? <Avatar name={chat.me?.name ?? "You"} src={chat.me?.avatarUrl} size="sm" /> : null}
                  </div>
                );
              })}
              {!chat.messages.length ? (
                <div className="dm__welcome dm__welcome--inline">
                  <p>No messages yet. Say hello to @{chat.active.other.handle}.</p>
                </div>
              ) : null}
            </div>

            <div className="composer">
              <div className="composer__inner">
                <InputBar
                  enterToSend={enterToSend}
                  placeholder={`Message @${chat.active.other.handle}…`}
                  data-smoke="dm-composer"
                  value={draft}
                  onChange={(next) => {
                    setDraft(next);
                    if (next.trim()) chat.setTyping(true);
                  }}
                  onSend={(message) => {
                    const text = message.content.trim();
                    if (!text) return;
                    void chat.send(text).then((result) => {
                      setSendError(result.ok ? null : result.error ?? "Could not send.");
                    });
                  }}
                />
                {sendError ? (
                  <div className="composer__hint" style={{ color: "var(--error)" }}>{sendError}</div>
                ) : null}
              </div>
            </div>
          </>
        ) : (
          <div className="dm__welcome">
            <span className="dm__welcome-icon"><Icon name="message" size={20} /></span>
            <h3>Private conversations</h3>
            <p>
              Share your ID <strong>@{chat.me?.handle ?? "—"}</strong> with a teammate, or connect using
              theirs.
            </p>
            <Button
              size="sm"
              leading={<Icon name="plus" size={13} />}
              onClick={() => setConnectOpen(true)}
            >
              Connect by ID
            </Button>
          </div>
        )}
      </section>

      <ConnectDialog chat={chat} open={connectOpen} onClose={() => setConnectOpen(false)} />
    </div>
  );
}
