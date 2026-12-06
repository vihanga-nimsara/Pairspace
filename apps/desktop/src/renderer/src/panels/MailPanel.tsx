import { useMemo, useState } from "react";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
  Avatar,
  Badge,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  Icon,
  IconTile,
  Input,
} from "@pairspace/ui";
import type { GmailMessage } from "@pairspace/shared";
import { timeAgo } from "../lib/hub";
import type { GmailState } from "../lib/use-gmail";

function ConnectCard({ gmail }: { gmail: GmailState }) {
  if (gmail.error) {
    return (
      <Alert variant="destructive" className="mail-alert">
        <Icon name="alert" size={15} />
        <AlertTitle>Gmail needs attention</AlertTitle>
        <AlertDescription>{gmail.error}</AlertDescription>
        <AlertAction>
          <Button
            size="sm"
            variant="secondary"
            leading={<Icon name="inbox" size={13} />}
            onClick={() => void gmail.connect()}
          >
            Reconnect Gmail
          </Button>
        </AlertAction>
      </Alert>
    );
  }

  return (
    <div className="mail-connect">
      <IconTile variant="elevated" size="lg">
        <Icon name="inbox" size={20} />
      </IconTile>
      <div style={{ minWidth: 0 }}>
        <div className="mail-connect__title">Read and send Gmail here</div>
        <div className="t-caption">
          Connect a Google account to see the inbox, open messages and send mail without leaving PairSpace.
        </div>
      </div>
      <Button size="sm" leading={<Icon name="inbox" size={13} />} onClick={() => void gmail.connect()}>
        Connect Gmail
      </Button>
    </div>
  );
}

function MessageDialog({
  message,
  loading,
  onClose,
}: {
  message: GmailMessage | null;
  loading: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        size="lg"
        title={message?.subject ?? (loading ? "Opening message…" : "Message")}
        description={
          message
            ? `${message.fromName} <${message.from}> · ${timeAgo(message.date)}`
            : "Fetching the message body from Gmail."
        }
        footer={
          <DialogClose asChild>
            <Button variant="secondary" size="sm">Close</Button>
          </DialogClose>
        }
      >
        {loading || !message ? (
          <div className="mail-body mail-body--loading">Loading message…</div>
        ) : (
          <>
            <div className="mail-from">
              <Avatar name={message.fromName} src={message.avatarUrl} size="md" />
              <div style={{ minWidth: 0 }}>
                <div className="mail-from__name">{message.fromName}</div>
                <div className="t-caption t-truncate">{message.from}</div>
              </div>
              <span className="mail-from__to t-caption t-truncate">to {message.to}</span>
            </div>
            {message.bodyType === "html" ? (
              <iframe
                className="mail-frame"
                sandbox=""
                referrerPolicy="no-referrer"
                title={message.subject}
                srcDoc={`<!doctype html><meta charset="utf-8"><base target="_blank"><style>body{font:13px/1.55 Inter,system-ui,sans-serif;color:#e8e8ec;background:#0e0e10;margin:0;padding:16px}img{max-width:100%;height:auto}a{color:#a2bcff}</style>${message.body}`}
              />
            ) : (
              <pre className="mail-body">{message.body}</pre>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ComposeDialog({
  gmail,
  open,
  onClose,
}: {
  gmail: GmailState;
  open: boolean;
  onClose: () => void;
}) {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit() {
    setError(null);
    setSending(true);
    const result = await gmail.send({ to, subject, body });
    setSending(false);
    if (result.ok) {
      setSent(true);
      setTo("");
      setSubject("");
      setBody("");
      window.setTimeout(onClose, 900);
    } else {
      setError(result.error ?? "Could not send the message.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent
        title="New message"
        description={`Sent from ${gmail.data?.account.email ?? "your connected Gmail account"}.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" size="sm">Cancel</Button>
            </DialogClose>
            <Button
              size="sm"
              leading={<Icon name="send" size={13} />}
              loading={sending}
              disabled={!to.trim() || !body.trim() || sent}
              onClick={() => void submit()}
            >
              {sent ? "Sent" : "Send"}
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label className="field">
            <span className="field__label">To</span>
            <Input
              autoFocus
              type="email"
              placeholder="teammate@example.com"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
          <label className="field">
            <span className="field__label">Subject</span>
            <Input
              placeholder="Project update"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
            />
          </label>
          <label className="field">
            <span className="field__label">Message</span>
            <textarea
              className="textarea"
              rows={6}
              placeholder="Write your message…"
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
          </label>
          {error ? (
            <p className="t-caption" style={{ color: "var(--error)", margin: 0 }}>
              {error}
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MailPanel({ gmail }: { gmail: GmailState }) {
  const [composeOpen, setComposeOpen] = useState(false);
  const [selected, setSelected] = useState<GmailMessage | null>(null);
  const [opening, setOpening] = useState(false);
  const messages = gmail.data?.messages ?? [];
  const unread = useMemo(() => messages.filter((mail) => mail.unread).length, [messages]);

  async function openMessage(id: string) {
    setOpening(true);
    setSelected(null);
    const message = await gmail.open(id);
    setOpening(false);
    if (message) setSelected(message);
  }

  const connected = Boolean(gmail.data?.account.email);

  return (
    <div className="pane">
      <div className="toolbar toolbar--bordered">
        <div className="panel-head__text">
          <div className="panel-head__title">Mail</div>
          <div className="panel-head__sub">
            {connected
              ? `${gmail.data?.account.email} · ${messages.length} in inbox · ${unread} unread`
              : "Gmail · connect a Google account to read and send"}
          </div>
        </div>
        {gmail.enabled && connected ? (
          <>
            <Button
              size="sm"
              variant="secondary"
              leading={<Icon name="refresh" size={13} />}
              loading={gmail.status === "loading"}
              onClick={() => void gmail.refresh()}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              leading={<Icon name="send" size={13} />}
              data-smoke="mail-compose"
              onClick={() => setComposeOpen(true)}
            >
              Compose
            </Button>
          </>
        ) : null}
      </div>

      <div className="pane__scroll">
        {!gmail.enabled || (!connected && gmail.status === "idle") ? (
          <div className="section section--wide">
            <ConnectCard gmail={gmail} />
          </div>
        ) : null}

        {gmail.enabled && gmail.status === "loading" && !gmail.data ? (
          <div className="section section--wide">
            <div className="empty">
              <span className="empty__icon"><Icon name="inbox" size={18} /></span>
              <span className="empty__title">Reading your inbox</span>
              <span className="empty__text">Gmail usually answers in a second.</span>
            </div>
          </div>
        ) : null}

        {gmail.enabled && gmail.status === "error" ? (
          <div className="section section--wide">
            <ConnectCard gmail={gmail} />
          </div>
        ) : null}

        {connected && messages.length ? (
          <div className="section section--wide">
            <div className="mail-list">
              {messages.map((mail) => (
                <button
                  key={mail.id}
                  type="button"
                  className="mail-row"
                  data-unread={mail.unread}
                  onClick={() => void openMessage(mail.id)}
                >
                  <span className="mail-row__dot" aria-hidden="true" />
                  <Avatar name={mail.fromName} src={mail.avatarUrl} size="sm" />
                  <span className="mail-row__text">
                    <span className="mail-row__top">
                      <span className="mail-row__from t-truncate">{mail.fromName}</span>
                      <span className="mail-row__subject t-truncate">{mail.subject}</span>
                    </span>
                    <span className="mail-row__snippet t-truncate">{mail.snippet}</span>
                  </span>
                  <span className="mail-row__time">{timeAgo(mail.date)}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {connected && !messages.length && gmail.status === "ready" ? (
          <div className="section section--wide">
            <div className="empty">
              <span className="empty__icon"><Icon name="inbox" size={18} /></span>
              <span className="empty__title">Inbox zero</span>
              <span className="empty__text">No messages in this Gmail inbox.</span>
            </div>
          </div>
        ) : null}
      </div>

      {composeOpen ? <ComposeDialog gmail={gmail} open onClose={() => setComposeOpen(false)} /> : null}
      {opening || selected ? (
        <MessageDialog message={selected} loading={opening} onClose={() => setSelected(null)} />
      ) : null}
    </div>
  );
}
