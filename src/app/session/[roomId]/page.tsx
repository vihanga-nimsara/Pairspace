"use client";

import { useState } from "react";
import { useRoomSocket } from "@/lib/socket-client";

// Placeholder until real auth is wired in — see README.
const DEMO_NAME = "You";

export default function SessionPage({ params }: { params: { roomId: string } }) {
  const { roomId } = params;
  const { participants, messages, clipboardFeed, sendMessage, shareClipboard } = useRoomSocket(
    roomId,
    DEMO_NAME
  );

  const [chatInput, setChatInput] = useState("");
  const [clipInput, setClipInput] = useState("");
  const [copied, setCopied] = useState(false);

  function copyInviteLink() {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <main className="ide-shell" style={{ maxWidth: 1000 }}>
      <div className="titlebar" style={{ justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>
            PairSpace — session #{roomId}
          </span>
          <button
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
        <span style={{ fontSize: 12, color: "var(--green-live)" }}>
          {participants.length} online
        </span>
      </div>

      <div style={{ display: "flex", minHeight: 480 }}>
        {/* participants */}
        <aside style={{ width: 200, background: "var(--bg-sidebar)", padding: "14px 12px" }}>
          <div style={{ fontSize: 11, color: "var(--text-dim)", marginBottom: 10 }}>
            PARTICIPANTS
          </div>
          {participants.map((p) => (
            <div key={p.socketId} style={{ fontSize: 13, padding: "5px 0", color: "var(--text-main)" }}>
              {p.name} {!p.mic && <span style={{ color: "var(--red-leave)" }}>(muted)</span>}
            </div>
          ))}
        </aside>

        {/* main: clipboard share demo */}
        <section style={{ flex: 1, background: "var(--bg-editor)", padding: 20 }}>
          <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 8 }}>
            {/* Real capture needs a small Electron/browser-extension listener on the
                OS clipboard — a web page alone can't see what you copy in VS Code.
                This textarea simulates that event for now. */}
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
          {clipboardFeed.map((entry, i) => (
            <div
              key={i}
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
              <div style={{ color: "var(--text-dim)", marginBottom: 4 }}>{entry.name} copied:</div>
              <div style={{ color: "var(--text-main)", whiteSpace: "pre-wrap" }}>{entry.code}</div>
            </div>
          ))}
        </section>

        {/* chat */}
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
              <div key={i} style={{ marginBottom: 10, fontSize: 13 }}>
                <div style={{ color: "var(--text-bright)", fontSize: 12 }}>{m.name}</div>
                <div style={{ color: "var(--text-main)" }}>{m.text}</div>
              </div>
            ))}
          </div>
          <div style={{ padding: 10, borderTop: "1px solid var(--border)", display: "flex", gap: 6 }}>
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && chatInput.trim()) {
                  sendMessage(chatInput);
                  setChatInput("");
                }
              }}
              placeholder="Message the room…"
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
    </main>
  );
}
