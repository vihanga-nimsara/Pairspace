"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { useRoomSocket } from "@/lib/socket-client";
import { UserPlus, MessageSquare } from "lucide-react";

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

export default function SessionPage() {
  const params = useParams();
  const roomId = params?.roomId as string;
  const router = useRouter();

  const [activeFile, setActiveFile] = useState("ai_assistant.chat");
  const files = ["ai_assistant.chat", "scratch.md", "status.sh"];

  const [isHost, setIsHost] = useState(false);
  const [name, setName] = useState("");
  const [nameInput, setNameInput] = useState("");

  useEffect(() => {
    const storedHost = sessionStorage.getItem("pairspace_host");
    setIsHost(storedHost === roomId);
    sessionStorage.removeItem("pairspace_host");
  }, [roomId]);

  const {
    participants,
    messages,
    hostId,
    kicked,
    syncVer,
    sendMessage,
    addAiMessage,
    kickParticipant,
    transferHost,
    leaveRoom,
    syncMessages,
  } = useRoomSocket(roomId, name, isHost);

  const myEntry = participants.find((p) => p.name === name);
  const myId = myEntry?.socketId;
  const amHost = hostId === myId;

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
  const [sentChat, setSentChat] = useState<{ name: string; text: string; timestamp: number }[]>([]);
  const [copied, setCopied] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<ContextMenu | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);

  const feed = useMemo(() => {
    const items: any[] = [];
    const seenIds = new Set<number>();
    const dupKeys = new Set<string>();

    for (const s of sentChat) {
      const key = `${s.name}:${s.text}`;
      dupKeys.add(key);
      items.push({ ...s, type: "chat:new", _local: true });
    }

    for (const m of (messages as any[])) {
      if (m.id && seenIds.has(m.id)) continue;
      if (m.id) seenIds.add(m.id);

      const key = `${m.name || ""}:${m.text || ""}`;
      if (m.type === "chat:new" && dupKeys.has(key)) {
        const idx = items.findIndex(
          (item: any) => item._local && `${item.name || ""}:${item.text || ""}` === key
        );
        if (idx >= 0) items[idx] = { ...m, _confirmed: true };
        continue;
      }
      items.push(m);
    }

    items.sort((a, b) => (a.timestamp || a._ts || 0) - (b.timestamp || b._ts || 0));
    return items;
  }, [sentChat, messages, syncVer]);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [feed]);

  function handleSendChat() {
    const text = chatInput.trim();
    if (!text) return;
    sendMessage(text);
    setSentChat((prev) => [...prev, { name, text, timestamp: Date.now() }]);
    if (text.startsWith("/ask ")) {
      const question = text.slice(5);
      setTimeout(() => addAiMessage(`// Analyzing: ${question}\n// Simulated AI response.\n// Wire this to OpenRouter/Groq for real inference.`), 800);
    }
    setChatInput("");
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
      <main className="relative min-h-screen bg-[#0a0b0d]">
        <video autoPlay loop muted playsInline className="fixed inset-0 w-full h-full object-cover">
          <source src="/autumn-rain-pixel-moewalls-com.mp4" type="video/mp4" />
        </video>
        <div className="fixed inset-0 bg-[#0a0b0d]/70 z-0" />
        <div className="relative z-10 max-w-lg mx-auto" style={{ paddingTop: "15vh" }}>
          <div className="bg-ide-panel border border-ide-border shadow-[0_30px_60px_-15px_rgba(0,0,0,0.8)]">
            <div className="bg-ide-chrome px-5 py-2.5 border-b border-ide-border font-mono text-xs text-gray-400">
              PairSpace — join #{roomId}
            </div>
            <div className="p-8 text-center">
              <h2 className="font-mono text-base text-gray-200 mb-2 font-normal">
                Enter your name to join
              </h2>
              <p className="font-mono text-xs text-ide-comment mb-5">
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
                className="w-full bg-transparent border border-ide-border focus:border-blue-500 focus:ring-1 focus:ring-blue-500/50 focus:outline-none transition-colors text-gray-200 px-3.5 py-3 rounded font-mono text-sm mb-4"
              />
              <button
                className="bg-[#0070f3] text-white hover:bg-[#0051a8] px-4 py-2 text-xs font-mono font-medium tracking-tight border border-transparent transition-all"
                onClick={() => { if (nameInput.trim()) setName(nameInput.trim()); }}
              >
                Join Room
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  function renderContent() {
    switch (activeFile) {
      case "ai_assistant.chat":
        return (
          <div className="flex flex-col h-full">
            <div className="flex items-center gap-2 mb-4">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleSendChat(); }}
                placeholder="Type a message... (/ask for AI)"
                className="flex-1 bg-transparent border border-ide-border focus:border-blue-500 focus:ring-1 focus:ring-blue-500/50 focus:outline-none transition-colors text-gray-200 px-3.5 py-2 rounded font-mono text-xs"
              />
              <button
                onClick={handleSendChat}
                className="bg-[#0070f3] text-white hover:bg-[#0051a8] px-4 py-2 text-xs font-mono font-medium tracking-tight border border-transparent transition-all"
              >
                Send
              </button>
              <button
                onClick={syncMessages}
                title="Refresh messages"
                className="border border-[#1f1f1f] bg-transparent hover:bg-[#111111] text-gray-400 hover:text-gray-200 px-3 py-2 text-xs font-mono transition-all"
              >
                &#x21bb;
              </button>
            </div>
            <div
              ref={feedRef}
              className="flex-1 overflow-y-auto bg-[#000000] border border-[#1f1f1f] rounded p-4 flex flex-col gap-2"
              style={{ minHeight: 0 }}
            >
              {feed.length === 0 && (
                <div className="text-gray-600 text-xs font-mono text-center py-8">
                  No messages yet. Start the conversation!
                </div>
              )}
              {feed.map((item, i) => {
                if (item.system) {
                  return (
                    <div key={i} className="flex items-center gap-2 px-3 py-1.5 bg-[#0a2012]/30 border border-[#193c22]/50 rounded text-[11px] font-mono text-gray-400 max-w-max">
                      <UserPlus className="text-[#00e154]" size={12} />
                      {item.text}
                    </div>
                  );
                }
                return (
                  <div key={i} className="border-b border-[#1f1f1f] pb-2 mb-1 last:border-0 last:mb-0 last:pb-0">
                    <span className="text-[#52b788] font-mono text-xs flex items-center gap-1.5 mb-0.5">
                      <MessageSquare className="text-gray-500" size={10} />
                      {item.name || "System"}
                    </span>
                    <p className="text-gray-300 font-mono text-xs pl-4 whitespace-pre-wrap">{item.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        );

      case "scratch.md":
        return (
          <div className="flex flex-col h-full">
            <textarea
              className="w-full flex-1 bg-transparent p-0 text-xs font-mono text-gray-300 placeholder-gray-600 focus:outline-none resize-none"
              placeholder={`/**\n *  (\u{1F58A}\uFE0F__\u{1F58A}\uFE0F) Local Scratch Buffer\n *  --------------------------------------------------\n *  - Stash temporary API tokens, messy regex chains,\n *    or names of variables you'll rename later.\n *  - Private to your terminal context (Not shared).\n */`}
              spellCheck={false}
            />
          </div>
        );

      case "status.sh":
        return (
          <div className="flex flex-col gap-4">
            <div className="text-ide-comment text-xs">$ pairspace --peers --status</div>
            <div className="text-[var(--green-live)] text-xs font-mono">
              <span className="text-[var(--green-live)]">[OK]</span> Active Peers: {participants.length}
            </div>
            <div className="space-y-1">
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
            <div className="mt-3">
              {amHost && (
                <div className="space-y-2">
                  <div className="text-xs text-gray-500 font-mono uppercase tracking-wider">Admin</div>
                  <button
                    className="border border-[#1f1f1f] bg-transparent hover:bg-[#111111] text-gray-400 hover:text-red-400 text-xs font-mono px-4 py-2 transition-all block"
                    onClick={() => {
                      if (participants.length <= 1) return;
                      const next = participants.find((p) => p.socketId !== myId);
                      if (next) transferHost(next.socketId);
                    }}
                    disabled={participants.length <= 1}
                  >
                    Transfer Host
                  </button>
                  <button
                    className="border border-[#1f1f1f] bg-transparent hover:bg-[#111111] text-gray-400 hover:text-red-400 text-xs font-mono px-4 py-2 transition-all block"
                    onClick={() => {
                      fetch("/api/ws", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "room:end", roomId, name }) });
                      router.push("/");
                    }}
                  >
                    End Session
                  </button>
                </div>
              )}
            </div>
            <div className="mt-3 pt-3 border-t border-[#1f1f1f]">
              <div className="text-xs text-gray-500 font-mono uppercase tracking-wider mb-2">Screen Share</div>
              <div className="space-y-2">
                {participants.slice(0, 1).map((p) => {
                  const isMe = p.socketId === myId;
                  const isSharing = isMe && screenStream;
                  return (
                    <div key={p.socketId}>
                      {isSharing && (
                        <video ref={screenVideoRef} autoPlay muted playsInline className="w-full aspect-video bg-black rounded border border-[#1f1f1f] mb-2 object-contain" />
                      )}
                      {isMe && (
                        isSharing ? (
                          <button onClick={stopScreenShare} className="border border-[#1f1f1f] bg-transparent hover:bg-[#111111] text-gray-400 hover:text-red-400 text-xs font-mono px-4 py-2 transition-all">■ Stop Share</button>
                        ) : (
                          <button onClick={startScreenShare} className="border border-[#1f1f1f] bg-transparent hover:bg-[#111111] text-gray-400 hover:text-gray-200 text-xs font-mono px-4 py-2 transition-all">▣ Share Screen</button>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
    }
  }

  return (
    <main className="relative min-h-screen bg-[#0a0b0d]">
      <video autoPlay loop muted playsInline className="fixed inset-0 w-full h-full object-cover">
        <source src="/autumn-rain-pixel-moewalls-com.mp4" type="video/mp4" />
      </video>
      <div className="fixed inset-0 bg-[#0a0b0d]/70 z-0" />

      <div className="relative z-10 max-w-5xl mx-auto py-12 px-4">
        <div className="bg-ide-panel border border-ide-border shadow-[0_30px_60px_-15px_rgba(0,0,0,0.8)] overflow-hidden" style={{ height: "calc(100vh - 160px)", maxHeight: 720 }}>
          {/* titlebar */}
          <div className="bg-ide-chrome px-5 py-2.5 border-b border-ide-border flex items-center justify-between font-mono text-xs text-gray-400 select-none">
            <div className="flex items-center gap-3">
              <span>PairSpace — room://{roomId}</span>
              <button
                onClick={copyInviteLink}
                className="bg-[#0070f3] text-white hover:bg-[#0051a8] px-4 py-1.5 text-[10px] font-mono font-medium tracking-tight border border-transparent transition-all"
              >
                {copied ? "Copied!" : "Copy Invite Link"}
              </button>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[var(--green-live)]">{participants.length} online</span>
              {amHost && (
                <button
                  onClick={() => {
                    fetch("/api/ws", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "room:end", roomId, name }) });
                    router.push("/");
                  }}
                  className="border border-[#1f1f1f] bg-transparent hover:bg-[#111111] text-gray-400 hover:text-red-400 text-[10px] font-mono px-3 py-1.5 transition-all"
                >
                  End Session
                </button>
              )}
              <button
                onClick={() => { leaveRoom(); router.push("/"); }}
                className="border border-[#1f1f1f] bg-transparent hover:bg-[#111111] text-gray-400 hover:text-red-400 text-[10px] font-mono px-3 py-1.5 transition-all"
              >
                Leave Session
              </button>
              <LiveTime />
            </div>
          </div>

          <div className="flex flex-row" style={{ height: "calc(100% - 36px)" }}>
            {/* file tree sidebar */}
            <aside className="w-48 bg-ide-chrome border-r border-ide-border overflow-y-auto flex-shrink-0">
              <div className="px-3 py-2 text-[10px] text-gray-500 uppercase tracking-wider font-mono">Explorer</div>
              {files.map((f) => (
                <div
                  key={f}
                  className={`flex items-center gap-2 px-3 py-1.5 font-mono text-xs cursor-pointer border-l-2 transition-colors ${
                    activeFile === f
                      ? "bg-blue-900/20 text-gray-200 border-l-blue-500"
                      : "text-gray-500 hover:text-gray-300 border-l-transparent hover:border-l-gray-500"
                  }`}
                  onClick={() => setActiveFile(f)}
                >
                  {activeFile === f ? "▸" : " "} {f}
                </div>
              ))}
            </aside>

            {/* content area */}
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* tab strip */}
              <div className="bg-ide-chrome border-b border-ide-border flex overflow-x-auto">
                <div className="flex items-center gap-1.5 px-4 py-1.5 border-r border-ide-border bg-ide-panel text-xs font-mono text-gray-200 whitespace-nowrap select-none">
                  <span className="text-blue-400">●</span> {activeFile}
                </div>
              </div>
              {/* content canvas */}
              <div className="flex-1 overflow-y-auto p-6 md:p-8 font-mono text-sm tracking-tight text-gray-200 leading-relaxed">
                {renderContent()}
              </div>
            </div>
          </div>
        </div>

        {/* status bar */}
        <div className="bg-[var(--blue-status)] h-6 flex items-center px-3 text-[11.5px] text-white font-ui justify-between">
          <div className="flex items-center gap-3.5">
            <span className="flex items-center gap-1">{"\u{1F6E0}\uFE0F"} main</span>
            <span className="flex items-center gap-1">PairSpace v1.0.0 (MVP)</span>
          </div>
          <div className="text-white/70">// Built for hackers who live in the terminal.</div>
          <div className="flex items-center gap-3">
            <span>Ln 1, Col 1</span>
            <span>Spaces: 2</span>
            <span>UTF-8</span>
            <span>TypeScript JSX</span>
          </div>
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
    </main>
  );
}
