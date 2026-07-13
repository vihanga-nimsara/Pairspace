"use client";

import { useState, useRef, useEffect, useMemo } from "react";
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
      className="font-mono"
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
      {p.isHost && <span className="font-mono" style={{ color: "var(--green-live)", fontSize: 11 }}>👑</span>}
      <span className="font-mono" style={{ flex: 1 }}>{p.name}{isMe ? " (you)" : ""}</span>
      {!p.mic && <span className="font-mono" style={{ color: "var(--red-leave)", fontSize: 11 }}>muted</span>}
    </div>
  );
}

function PomodoroTimer() {
  const WORK = 25 * 60;
  const BREAK = 5 * 60;
  const [mode, setMode] = useState<"idle" | "focus" | "paused" | "break">("idle");
  const [seconds, setSeconds] = useState(WORK);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function clear() {
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
  }

  function startTimer(duration: number) {
    clear();
    intervalRef.current = setInterval(() => {
      setSeconds((s) => {
        if (s <= 1) {
          clear();
          if (mode === "focus") {
            setMode("break");
            setSeconds(BREAK);
            startTimer(BREAK);
            return BREAK;
          }
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }

  function handleStart() {
    setMode("focus");
    setSeconds(WORK);
    startTimer(WORK);
  }

  function handlePause() {
    clear();
    setMode("paused");
  }

  function handleResume() {
    setMode(mode === "paused" ? "focus" : "break");
    startTimer(seconds);
  }

  function handleReset() {
    clear();
    setMode("idle");
    setSeconds(WORK);
  }

  const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  const running = mode === "focus" || mode === "break";
  const isIdle = mode === "idle";
  const isPaused = mode === "paused";
  const isBreak = mode === "break";
  const label = isBreak
    ? `☕ break.sh // ${fmt(seconds)}`
    : isIdle
      ? `🍅 pomodoro.sh // WORK_SESSION: 25:00`
      : `🧠 focus.exe // ${fmt(seconds)}`;

  useEffect(() => {
    return () => clear();
  }, []);

  return (
    <span className="font-mono text-xs flex items-center gap-2">
      <span className={isBreak ? "text-ide-comment" : "text-amber-500"}>
        [ {label} ]
      </span>
      {!running && !isPaused && (
        <span className="text-gray-500 hover:text-gray-300 cursor-pointer" onClick={handleStart}>
          [ ▶ Start ]
        </span>
      )}
      {running && (
        <span className="text-gray-500 hover:text-gray-300 cursor-pointer" onClick={handlePause}>
          [ ⏸ Pause ]
        </span>
      )}
      {isPaused && (
        <span className="text-gray-500 hover:text-gray-300 cursor-pointer" onClick={handleResume}>
          [ ▶ Resume ]
        </span>
      )}
      {!isIdle && (
        <span className="text-gray-500 hover:text-gray-300 cursor-pointer" onClick={handleReset}>
          [ 🔄 Reset ]
        </span>
      )}
    </span>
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
    leaveRoom,
  } = useRoomSocket(roomId, name, isHost);

  const myEntry = participants.find((p) => p.name === name);
  const myId = myEntry?.socketId;
  const amHost = hostId === myId;

  const filteredMessages = messages.filter((m, i, arr) => {
    if ("system" in m && i > 0 && "system" in arr[i - 1] && (arr[i - 1] as any).text === (m as any).text) {
      return false;
    }
    return true;
  });

  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);

  async function startScreenShare() {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      setScreenStream(stream);
      if (screenVideoRef.current) screenVideoRef.current.srcObject = stream;
      stream.getVideoTracks()[0]?.addEventListener("ended", () => stopScreenShare());
    } catch {}
  }

  function stopScreenShare() {
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      setScreenStream(null);
      if (screenVideoRef.current) screenVideoRef.current.srcObject = null;
    }
  }

  const [chatInput, setChatInput] = useState("");
  const [clipInput, setClipInput] = useState("");
  const [sentFeed, setSentFeed] = useState<{ name: string; code: string; timestamp: number }[]>([]);
  const lastFeedIdRef = useRef(0);
  const [copied, setCopied] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<ContextMenu | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [sidebarTab, setSidebarTab] = useState<"peers" | "scratch">("peers");
  const chatRef = useRef<HTMLDivElement>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [atBottom, setAtBottom] = useState(true);
  const prevLenRef = useRef(messages.length);
  const feedItems = useMemo(() => {
    const seen = new Set<string>();
    const all: { name: string; code: string; timestamp: number }[] = [];
    for (const item of [...clipboardFeed, ...sentFeed]) {
      const key = item.code + item.name + item.timestamp;
      if (!seen.has(key)) { seen.add(key); all.push(item); }
    }
    return all;
  }, [clipboardFeed, sentFeed]);

  function isAtBottom(threshold = 20) {
    const el = chatRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
  }

  function scrollToBottom() {
    const el = chatRef.current;
    if (el) { el.scrollTop = el.scrollHeight; }
  }

  useEffect(() => {
    if (messages.length > prevLenRef.current) {
      if (!isAtBottom()) {
        setUnreadCount((c) => c + messages.length - prevLenRef.current);
      }
    }
    prevLenRef.current = messages.length;
  }, [messages.length]);

  function handleChatScroll() {
    const bottom = isAtBottom();
    setAtBottom(bottom);
    if (bottom && unreadCount > 0) {
      setUnreadCount(0);
    }
  }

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
    <main style={{ minHeight: "100vh", backgroundImage: "url(/session-bg.jpg)", backgroundSize: "cover", backgroundPosition: "center", backgroundAttachment: "fixed" }}>
      <div className="ide-shell" style={{ maxWidth: 1180, margin: "36px auto" }}>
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
          {amHost && (
          <button
            style={{
              background: "var(--red-leave)",
              color: "#fff",
              border: "none",
              padding: "3px 10px",
              borderRadius: 3,
              fontSize: 11,
              cursor: "pointer",
            }}
            onClick={() => {
              fetch("/api/ws", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "room:end", roomId, name }) });
              router.push("/");
            }}
          >
            End Session
          </button>
          )}
          <button
            className="btn-danger"
            onClick={() => { leaveRoom(); router.push("/"); }}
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
        {/* left sidebar with tabs */}
        <aside style={{ width: 200, background: "var(--bg-sidebar)", display: "flex", flexDirection: "column" }}>
          {/* tab bar */}
          <div className="flex flex-row items-center w-full bg-[#1c1f26] border-b border-[#252932]">
            <div
              className={`px-3 py-1.5 text-[11px] font-mono cursor-pointer select-none border-r border-[#252932] ${sidebarTab === "peers" ? "bg-[#121418] text-gray-200 border-t-[1.5px] border-t-[#569cd6]" : "text-gray-500 hover:text-gray-300 border-t-[1.5px] border-t-transparent"}`}
              onClick={() => setSidebarTab("peers")}
            >
              👥 peers
            </div>
            <div
              className={`px-3 py-1.5 text-[11px] font-mono cursor-pointer select-none ${sidebarTab === "scratch" ? "bg-[#121418] text-gray-200 border-t-[1.5px] border-t-[#569cd6]" : "text-gray-500 hover:text-gray-300 border-t-[1.5px] border-t-transparent"}`}
              onClick={() => setSidebarTab("scratch")}
            >
              📝 scratch
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {sidebarTab === "peers" ? (
              <div style={{ padding: "14px 12px", display: "flex", flexDirection: "column" }}>
                {/* Video streams */}
                <div style={{ marginBottom: 12 }}>
                  {participants.slice(0, 3).map((p) => {
                    const isMe = p.socketId === myId;
                    const isSharing = isMe && screenStream;
                    return (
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
                            overflow: "hidden",
                            position: "relative",
                          }}
                        >
                          {isSharing ? (
                            <video
                              ref={screenVideoRef}
                              autoPlay
                              muted
                              playsInline
                              style={{ width: "100%", height: "100%", objectFit: "contain" }}
                            />
                          ) : (
                            <>
                              <span style={{ fontSize: 20, opacity: 0.3 }}>📷</span>
                              <span>{p.name}&apos;s stream</span>
                            </>
                          )}
                        </div>
                        <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                          {isMe && (
                            isSharing ? (
                              <button onClick={stopScreenShare} className="font-mono text-[10px] bg-[#1c1f26] text-[var(--red-leave)] border border-[#252932] px-2 py-1 rounded-none cursor-pointer hover:bg-[#252932]">■ Stop Share</button>
                            ) : (
                              <button onClick={startScreenShare} className="font-mono text-[10px] bg-[#1c1f26] text-gray-400 border border-[#252932] px-2 py-1 rounded-none cursor-pointer hover:bg-[#252932] hover:text-gray-200">▣ Share Screen</button>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-dim)", marginBottom: 10 }}>
                  PARTICIPANTS
                </div>
                <div>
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
                      onClick={() => { leaveRoom(); router.push("/"); }}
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
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
                <textarea
                  className="w-full flex-1 bg-[#16191f] p-4 text-xs font-mono text-gray-300 placeholder-gray-600 focus:outline-none resize-none"
                  placeholder={`/**\n *  (\u{1F58A}\uFE0F__\u{1F58A}\uFE0F) Local Scratch Buffer\n *  --------------------------------------------------\n *  - Stash temporary API tokens, messy regex chains,\n *    or names of variables you'll rename later.\n *  - Private to your terminal context (Not shared).\n */`}
                  spellCheck={false}
                />
              </div>
            )}
          </div>

          {/* Spotify ambient player */}
          <div className="w-full bg-[#121418] border border-[#252932] p-1.5 rounded-none flex flex-col gap-1 overflow-hidden">
            <div className="text-ide-comment text-xs font-mono leading-relaxed">
              // 🎵 lofi_daemon.sh // Ambient frequencies active
            </div>
            <iframe
              src="https://open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn?utm_source=generator&theme=0"
              width="100%"
              height="80"
              frameBorder="0"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
              style={{ background: "#121418" }}
            />
          </div>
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
              setSentFeed((prev) => [{ name, code: clipInput, timestamp: Date.now() }, ...prev]);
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
          {feedItems.map((entry, i) => {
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
            position: "relative",
          }}
        >
          <div className="bg-ide-chrome px-4 py-2 border-b border-ide-border flex items-center justify-between font-mono text-xs text-gray-400">
            <span>
              CHAT.log
              {unreadCount > 0 && !atBottom && (
                <span className="text-[var(--blue)] animate-pulse ml-1.5">
                  M [ +{unreadCount} lines ]
                </span>
              )}
            </span>
          </div>
          <div
            ref={chatRef}
            onScroll={handleChatScroll}
            style={{ flex: 1, padding: 12, overflowY: "auto" }}
          >
            {filteredMessages.map((m, i) => (
              "system" in m ? (
                <div key={i} className="font-mono text-[10px] text-gray-600 italic leading-relaxed" style={{ marginBottom: 6 }}>
                  // {m.text}
                </div>
              ) : "ai" in m ? (
                <div key={i} className="font-mono" style={{ marginBottom: 10, fontSize: 13 }}>
                  <div className="text-[11px] text-[var(--green-live)] mb-0.5">[PairSpace AI]</div>
                  <div className="text-xs text-[var(--green-comment)] whitespace-pre-wrap">{m.text}</div>
                </div>
              ) : (
                <div key={i} className="font-mono" style={{ marginBottom: 10, fontSize: 13 }}>
                  <div className="text-xs text-[var(--text-bright)]">{m.name}</div>
                  <div className="text-[13px] text-[var(--text-main)]">{m.text}</div>
                </div>
              )
            ))}
          </div>
          {unreadCount > 0 && !atBottom && (
            <div className="absolute bottom-[52px] right-4 left-4 z-20 bg-[#1c1f26] border border-ide-border text-xs font-mono px-3 py-1.5 flex items-center justify-between text-gray-400 rounded cursor-pointer" onClick={scrollToBottom}>
              <span>{`// 👀 [STDOUT_APPEND] -> ${unreadCount} unread frames. Click to tail -f`}</span>
            </div>
          )}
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

      {/* bottom status bar with pomodoro */}
      <div className="bg-[#1c1f26] border-t border-[#252932] h-6 flex items-center px-3 text-[11px] text-white/80 font-ui justify-between">
        <div className="flex items-center gap-3">
          <PomodoroTimer />
        </div>
        <div className="flex items-center gap-3">
          <span>UTF-8</span>
          <span>Spaces: 2</span>
        </div>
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
      </div>
    </main>
  );
}
