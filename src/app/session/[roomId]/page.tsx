"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useRoomSocket } from "@/lib/socket-client";

function LiveTime() {
  const [time, setTime] = useState("");

  useEffect(() => {
    function tick() {
      const now = new Date();
      setTime(
        now.toLocaleTimeString("en-US", {
          hour12: false,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    }
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return <span className="live-time">{time}</span>;
}

type ContextMenu = {
  x: number;
  y: number;
  participantId: string;
};

function ParticipantRow({
  p,
  isMe,
  isHost,
  onContextMenu,
}: {
  p: { socketId: string; name: string; mic: boolean; isHost: boolean };
  isMe: boolean;
  isHost: boolean;
  onContextMenu: (e: React.MouseEvent, id: string) => void;
}) {
  return (
    <div
      onContextMenu={(e) => onContextMenu(e, p.socketId)}
      style={{
        fontSize: 13,
        padding: "6px 8px",
        borderRadius: 4,
        color: "var(--text-main)",
        cursor: "context-menu",
        display: "flex",
        alignItems: "center",
        gap: 6,
        background: isMe ? "rgba(86,156,214,0.12)" : "transparent",
      }}
    >
      {p.isHost && <span style={{ color: "var(--green-live)", fontSize: 11 }}>👑</span>}
      <span style={{ flex: 1 }}>{p.name}{isMe ? " (you)" : ""}</span>
      {!p.mic && <span style={{ color: "var(--red-leave)", fontSize: 11 }}>muted</span>}
    </div>
  );
}

export default function SessionPage({ params }: { params: { roomId: string } }) {
  const { roomId } = params;
  const router = useRouter();

  const [isHost, setIsHost] = useState(false);
  const [name, setName] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    const storedHost = sessionStorage.getItem("pairspace_host");
    setIsHost(storedHost === roomId);
    sessionStorage.removeItem("pairspace_host");
  }, [roomId]);

  const {
    participants,
    messages,
    clipboardFeed,
    hostId,
    kicked,
    sendMessage,
    shareClipboard,
    addAiMessage,
    kickParticipant,
    transferHost,
  } = useRoomSocket(roomId, name, isHost);

  const myEntry = participants.find((p) => p.name === name);
  const myId = myEntry?.socketId;
  const amHost = hostId === myId;

  const [chatInput, setChatInput] = useState("");
  const [clipInput, setClipInput] = useState("");
  const [copied, setCopied] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<ContextMenu | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setCtxMenu(null);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    if (kicked) router.push("/");
  }, [kicked, router]);

  function copyInviteLink() {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleContextMenu(e: React.MouseEvent, id: string) {
    e.preventDefault();
    if (!amHost || id === hostId) return;
    setCtxMenu({ x: e.clientX, y: e.clientY, participantId: id });
  }

  if (!name) {
    return (
      <main className="ide-shell" style={{ maxWidth: 500, margin: "80px auto" }}>
        <div className="titlebar">
          <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>PairSpace — join #{roomId}</span>
        </div>
        <div style={{ padding: "40px 32px", textAlign: "center", background: "var(--bg-editor)" }}>
          <h2 style={{ fontFamily: "var(--font-mono)", fontSize: 16, color: "var(--text-bright)", marginBottom: 8, fontWeight: 400 }}>
            Enter your name to join
          </h2>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--green-comment)", marginBottom: 20 }}>
            // This is how others will see you in the room.
          </p>
          <input
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && nameInput.trim()) {
                setName(nameInput.trim());
              }
            }}
            placeholder="Your name"
            autoFocus
            style={{
              width: "100%",
              background: "var(--bg-editor)",
              border: "1px solid var(--border)",
              color: "var(--text-main)",
              padding: "12px 14px",
              borderRadius: 4,
              fontFamily: "var(--font-mono)",
              fontSize: 14,
              marginBottom: 16,
              outline: "none",
            }}
          />
          <button
            className="btn"
            onClick={() => { if (nameInput.trim()) setName(nameInput.trim()); }}
            style={{
              background: "var(--blue-btn)",
              color: "#fff",
              border: "none",
              padding: "10px 24px",
              borderRadius: 3,
              fontSize: 14,
            }}
          >
            Join Room
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="ide-shell" style={{ maxWidth: 1000 }}>
      <div className="titlebar" style={{ justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>
            PairSpace — room://{roomId}
          </span>
          <button
            className="btn"
            onClick={copyInviteLink}
            style={{
              background: "var(--blue-btn)",
              color: "#fff",
              border: "none",
              padding: "3px 10px",
              borderRadius: 3,
              fontSize: 11,
              cursor: "pointer",
            }}
          >
            {copied ? "Copied!" : "Copy Invite Link"}
          </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <LiveTime />
          <span style={{ fontSize: 12, color: "var(--green-live)" }}>
            <span className="status-dot green" />{participants.length} online
          </span>
          <button
            className="btn-danger"
            onClick={() => router.push("/")}
            style={{
              background: "transparent",
              color: "var(--red-leave)",
              border: "1px solid var(--red-leave)",
              padding: "3px 10px",
              borderRadius: 3,
              fontSize: 11,
              cursor: "pointer",
            }}
          >
            Leave Session
          </button>
        </div>
      </div>

      <div style={{ display: "flex", minHeight: 480 }}>
        {/* participants + video + admin panel */}
        <aside style={{ width: 200, background: "var(--bg-sidebar)", padding: "14px 12px", display: "flex", flexDirection: "column" }}>
          {/* Video streams */}
          <div style={{ marginBottom: 12 }}>
            {participants.slice(0, 2).map((p) => (
              <div key={p.socketId} style={{ marginBottom: 8 }}>
                <div
                  style={{
                    width: "100%",
                    aspectRatio: "16/9",
                    background: "#0d0d0d",
                    borderRadius: 4,
                    border: "1px solid var(--border)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    color: "var(--text-dim)",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <span style={{ fontSize: 20, opacity: 0.3 }}>📷</span>
                  <span>{p.name}&apos;s stream</span>
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 4, fontSize: 11, color: "var(--text-dim)" }}>
                  <button className="btn-ghost" style={{ background: "transparent", border: "none", color: "var(--text-dim)", padding: "2px 4px", borderRadius: 2 }}>[ Mute ]</button>
                  <button className="btn-ghost" style={{ background: "transparent", border: "none", color: "var(--text-dim)", padding: "2px 4px", borderRadius: 2 }}>[ Share Screen ]</button>
                </div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 11, color: "var(--text-dim)", marginBottom: 10 }}>
            PARTICIPANTS
          </div>
          <div style={{ flex: 1 }}>
            {participants.map((p) => (
              <ParticipantRow
                key={p.socketId}
                p={p}
                isMe={p.socketId === myId}
                isHost={p.isHost}
                onContextMenu={handleContextMenu}
              />
            ))}
          </div>

          {amHost && (
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10, marginTop: 10 }}>
              <div style={{ fontSize: 11, color: "var(--green-live)", marginBottom: 8 }}>
                ADMIN
              </div>
              <button
                className="btn-ghost"
                onClick={() => {
                  if (participants.length <= 1) return;
                  const next = participants.find((p) => p.socketId !== myId);
                  if (next) transferHost(next.socketId);
                }}
                disabled={participants.length <= 1}
                style={{
                  width: "100%",
                  background: "transparent",
                  color: "var(--text-main)",
                  border: "1px solid var(--border)",
                  padding: "5px 8px",
                  borderRadius: 3,
                  fontSize: 11,
                  cursor: "pointer",
                  textAlign: "left",
                  marginBottom: 4,
                }}
              >
                Transfer Host
              </button>
              <button
                className="btn-danger"
                onClick={() => router.push("/")}
                style={{
                  width: "100%",
                  background: "transparent",
                  color: "var(--red-leave)",
                  border: "1px solid var(--red-leave)",
                  padding: "5px 8px",
                  borderRadius: 3,
                  fontSize: 11,
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                End Session
              </button>
            </div>
          )}
        </aside>

        {/* main: clipboard share demo */}
        <section style={{ flex: 1, background: "var(--bg-editor)", padding: 20 }}>
          <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 8 }}>
            SIMULATE CLIPBOARD SHARE
          </div>
          <textarea
            value={clipInput}
            onChange={(e) => setClipInput(e.target.value)}
            placeholder="paste code…"
            rows={4}
            style={{
              width: "100%",
              background: "#181818",
              color: "var(--text-main)",
              border: "1px solid var(--border)",
              borderRadius: 4,
              fontFamily: "var(--font-mono)",
              fontSize: 13,
              padding: 10,
            }}
          />
          <button
            className="btn"
            onClick={() => {
              if (!clipInput.trim()) return;
              shareClipboard(clipInput);
              setClipInput("");
            }}
            style={{
              marginTop: 8,
              background: "var(--blue-btn)",
              color: "#fff",
              border: "none",
              padding: "8px 16px",
              borderRadius: 3,
              fontSize: 13,
            }}
          >
            Share Clipboard
          </button>

          <div style={{ marginTop: 24, fontSize: 12, color: "var(--text-dim)" }}>
            CLIPBOARD FEED
          </div>
          {clipboardFeed.map((entry, i) => {
            const time = new Date(entry.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
            return (
              <div
                key={i}
                className="fade-in"
                style={{
                  marginTop: 8,
                  background: "#181818",
                  border: "1px solid var(--border)",
                  borderRadius: 4,
                  padding: "8px 10px",
                  fontFamily: "var(--font-mono)",
                  fontSize: 12.5,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                  <div style={{ color: "var(--green-comment)", fontSize: 11 }}>
                    // Received from {entry.name} at {time}
                  </div>
                  <button
                    className="btn-ghost"
                    onClick={() => navigator.clipboard.writeText(entry.code)}
                    style={{ background: "transparent", border: "none", color: "var(--blue)", padding: "2px 6px", borderRadius: 2, fontSize: 11 }}
                  >
                    [ Copy ]
                  </button>
                </div>
                <div style={{ color: "var(--text-main)", whiteSpace: "pre-wrap" }}>{entry.code}</div>
              </div>
            );
          })}
        </section>

        {/* chat + AI */}
        <aside
          style={{
            width: 260,
            background: "var(--bg-sidebar)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ flex: 1, padding: 12, overflowY: "auto" }}>
            {messages.map((m, i) => (
              "system" in m ? (
                <div key={i} style={{ marginBottom: 8, fontSize: 11.5, color: "var(--text-dim)", fontStyle: "italic" }}>
                  {m.text}
                </div>
              ) : "ai" in m ? (
                <div key={i} style={{ marginBottom: 10, fontSize: 13 }}>
                  <div style={{ color: "var(--green-live)", fontSize: 11, marginBottom: 2 }}>[PairSpace AI]</div>
                  <div style={{ color: "var(--green-comment)", whiteSpace: "pre-wrap", fontFamily: "var(--font-mono)", fontSize: 12 }}>{m.text}</div>
                </div>
              ) : (
                <div key={i} style={{ marginBottom: 10, fontSize: 13 }}>
                  <div style={{ color: "var(--text-bright)", fontSize: 12 }}>{m.name}</div>
                  <div style={{ color: "var(--text-main)" }}>{m.text}</div>
                </div>
              )
            ))}
          </div>
          <div style={{ padding: 10, borderTop: "1px solid var(--border)", display: "flex", gap: 6 }}>
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && chatInput.trim()) {
                  const text = chatInput.trim();
                  sendMessage(text);
                  if (text.startsWith("/ask ")) {
                    const question = text.slice(5);
                    setTimeout(() => addAiMessage(`// Analyzing: ${question}\n// Simulated AI response.\n// Wire this to OpenRouter/Groq for real inference.`), 800);
                  }
                  setChatInput("");
                }
              }}
              placeholder="Type a message or use /ask to query AI..."
              style={{
                flex: 1,
                background: "#1e1e1e",
                border: "1px solid var(--border)",
                borderRadius: 4,
                color: "var(--text-main)",
                fontSize: 12.5,
                padding: "6px 8px",
              }}
            />
          </div>
        </aside>
      </div>

      {/* right-click context menu */}
      {ctxMenu && (
        <div
          ref={menuRef}
          style={{
            position: "fixed",
            left: ctxMenu.x,
            top: ctxMenu.y,
            background: "var(--bg-sidebar)",
            border: "1px solid var(--border)",
            borderRadius: 4,
            boxShadow: "0 4px 16px rgba(0,0,0,0.4)",
            zIndex: 1000,
            minWidth: 160,
            padding: "4px 0",
          }}
        >
          <div
            onClick={() => {
              kickParticipant(ctxMenu.participantId);
              setCtxMenu(null);
            }}
            style={{
              padding: "8px 14px",
              fontSize: 13,
              color: "var(--red-leave)",
              cursor: "pointer",
            }}
          >
            Remove from Room
          </div>
          <div
            onClick={() => {
              transferHost(ctxMenu.participantId);
              setCtxMenu(null);
            }}
            style={{
              padding: "8px 14px",
              fontSize: 13,
              color: "var(--text-main)",
              cursor: "pointer",
            }}
          >
            Make Host
          </div>
        </div>
      )}
    </main>
  );
}
