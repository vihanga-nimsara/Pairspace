import { useEffect, useRef } from "react";
import { Avatar, Icon, InputBar } from "@pairspace/ui";
import { mentionParts, resolveMember } from "../lib/hub";
import type { DirectChatState } from "../lib/use-direct-chat";
import type { Hub } from "../lib/use-hub";
import { DirectChat } from "./DirectChat";

export function ChatPanel({
  hub,
  enterToSend,
  mode,
  onModeChange,
  direct,
}: {
  hub: Hub;
  enterToSend: boolean;
  mode: "project" | "direct";
  onModeChange: (mode: "project" | "direct") => void;
  direct: DirectChatState;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [hub.messages.length, hub.workspace.id, mode]);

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
              <Avatar key={member.id} name={member.name} size="sm" />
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
                return (
                  <div key={message.id} className="msg">
                    <div className="msg__avatar">
                      <Avatar name={author?.name ?? "Member"} size="sm" />
                    </div>
                    <div className="msg__body">
                      <div className="msg__meta">
                        <span className="msg__author">{author?.name ?? "Member"}</span>
                        <span className="msg__time">{message.at}</span>
                        {author?.id === "vihanga" ? <span className="badge">you</span> : null}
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
                onSend={(message) => {
                  if (message.content.trim()) hub.sendMessage(message.content.trim());
                }}
              />
              <div className="composer__hint">
                <span>
                  <Icon name="at" size={11} style={{ display: "inline", verticalAlign: "-1px", marginRight: 3 }} />
                  Mention a teammate to notify them
                </span>
                <span className="t-nums">{hub.workspace.members.length} members</span>
              </div>
            </div>
          </div>
        </>
      ) : (
        <DirectChat chat={direct} enterToSend={enterToSend} />
      )}
    </div>
  );
}
