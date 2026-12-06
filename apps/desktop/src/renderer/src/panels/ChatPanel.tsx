import { useEffect, useRef, useState } from "react";
import { Avatar, Icon, InputBar } from "@pairspace/ui";
import type { AuthState } from "@pairspace/shared";
import { mentionParts, resolveMember, type Member } from "../lib/hub";
import type { DirectChatState } from "../lib/use-direct-chat";
import type { Hub } from "../lib/use-hub";
import { DirectChat } from "./DirectChat";

export function ChatPanel({
  hub,
  auth,
  enterToSend,
  mode,
  onModeChange,
  direct,
  onMemberClick,
}: {
  hub: Hub;
  auth: AuthState;
  enterToSend: boolean;
  mode: "project" | "direct";
  onModeChange: (mode: "project" | "direct") => void;
  direct: DirectChatState;
  onMemberClick?: (member: Member) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");
  const [failedText, setFailedText] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [hub.messages.length, hub.workspace.id, mode]);

  useEffect(() => {
    setFailedText(null);
    setSendError(null);
  }, [hub.workspace.id]);

  function send(text: string) {
    const body = text.trim();
    if (!body) return;
    void hub.sendMessage(body).then((result) => {
      if (result.ok) {
        setFailedText(null);
        setSendError(null);
      } else {
        setFailedText(body);
        setSendError(result.error ?? "Could not send.");
      }
    });
  }

  return (
    <div className="pane">
      <div className="toolbar toolbar--bordered">
        <div className="panel-head__text">
          <div className="panel-head__title">
            {mode === "project" ? "Project feed" : "Direct messages"}
          </div>
          <div className="panel-head__sub">
            {mode === "project"
              ? `Everyone in ${hub.workspace.name} · ${hub.messages.length} messages`
              : `Private chats by ID · your ID @${direct.me?.handle ?? "…"}`}
          </div>
        </div>
        <div className="seg" role="group" aria-label="Chat mode">
          <button
            type="button"
            className="seg__item"
            aria-pressed={mode === "project"}
            data-smoke="chat-mode-project"
            onClick={() => onModeChange("project")}
          >
            Project
          </button>
          <button
            type="button"
            className="seg__item"
            aria-pressed={mode === "direct"}
            data-smoke="chat-mode-direct"
            onClick={() => onModeChange("direct")}
          >
            Direct
          </button>
        </div>
        {mode === "project" ? (
          <div className="avatar-stack" aria-label="Project members">
            {hub.workspace.members.map((member) => (
              <button
                key={member.id}
                type="button"
                className="avatar-stack__member"
                aria-label={`Open ${member.name}'s profile`}
                onClick={() => onMemberClick?.(member)}
              >
                <Avatar name={member.name} src={member.avatarUrl} size="sm" />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {mode === "project" ? (
        <>
          <div className="chat__scroll" ref={scrollRef}>
            <div className="thread">
              <div className="msg msg--system">Today</div>
              {hub.messages.map((message) => {
                const author = resolveMember(hub.workspace.members, message.authorId);
                const isMe =
                  auth.status === "signed-in"
                    ? author?.id === auth.user.id
                    : author?.id === "vihanga";
                return (
                  <div key={message.id} className="msg" data-own={isMe}>
                    <div className="msg__avatar">
                      <button
                        type="button"
                        className="member-avatar-button"
                        aria-label={`Open ${author?.name ?? "member"}'s profile`}
                        onClick={() => author && onMemberClick?.(author)}
                        disabled={!author}
                      >
                        <Avatar
                          name={author?.name ?? "Member"}
                          src={author?.avatarUrl}
                          size="sm"
                        />
                      </button>
                    </div>
                    <div className="msg__body">
                      <div className="msg__meta">
                        <span className="msg__author">{author?.name ?? "Member"}</span>
                        <span className="msg__time">{message.at}</span>
                        {isMe ? <span className="badge">you</span> : null}
                      </div>
                      <div className="msg__text">
                        {mentionParts(message.text).map((part, index) =>
                          part.mention ? (
                            <span key={index} className="mention">{part.text}</span>
                          ) : (
                            <span key={index}>{part.text}</span>
                          ),
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="composer">
            <div className="composer__inner">
              <InputBar
                enterToSend={enterToSend}
                placeholder={`Message ${hub.workspace.name}… use @ to mention someone`}
                data-smoke="composer"
                value={draft}
                onChange={setDraft}
                onSend={(message) => send(message.content)}
              />
              {sendError ? (
                <div className="composer__hint composer__hint--error">
                  <span>Message not sent — {sendError}</span>
                  {failedText ? (
                    <button
                      type="button"
                      className="composer__retry"
                      onClick={() => send(failedText)}
                    >
                      Retry
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="composer__hint">
                  <span>
                    <Icon name="at" size={11} style={{ display: "inline", verticalAlign: "-1px", marginRight: 3 }} />
                    Mention a teammate to notify them
                  </span>
                  <span className="t-nums">{hub.workspace.members.length} members</span>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        <DirectChat chat={direct} enterToSend={enterToSend} />
      )}
    </div>
  );
}
