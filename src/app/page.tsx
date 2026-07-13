"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

const DEMO_HOST_ID = "demo-user";

function Spinner() {
  return (
    <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="2" strokeOpacity="0.25" />
      <path d="M14 8a6 6 0 0 1-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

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

export default function HomePage() {
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function onScroll() { setScrolled(window.scrollY > 10); }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const [joinCode, setJoinCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [joinLoading, setJoinLoading] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [activeFile, setActiveFile] = useState("home.tsx");
  const files = ["home.tsx", "features.json", "SIGNALING.md", "clipboard_daemon.diff", "ai_assistant.chat", "FAQ.md", "keybindings.json", "status.sh", "CREDITS.md", "PRIVACY.md"];

  async function startSession() {
    setLoading(true);
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hostId: DEMO_HOST_ID }),
    });
    const data = await res.json();
    setLoading(false);
    if (data.code) setCreatedCode(data.code);
  }

  function goToSession(code: string) {
    setNavigating(true);
    sessionStorage.setItem("pairspace_host", code);
    router.push(`/session/${code}`);
  }

  async function joinSession() {
    if (!joinCode.trim()) return;
    setJoinLoading(true);
    await new Promise((r) => setTimeout(r, 400));
    router.push(`/session/${joinCode.trim().toLowerCase()}`);
  }

  function renderContent() {
    switch (activeFile) {
      case "home.tsx":
        return (
          <div className="text-center" style={{ paddingTop: 20 }}>
            <div className="text-ide-comment whitespace-pre text-left inline-block">
              {`/**
 *     /\\_/\\
 *    ( o.o )   PairSpace v1.0.0
 *     > ^ <    Status: Over-caffeinated & ready.
 * 
 * @description Pair programming, reimagined for hackers who live in the terminal.
 * @companion   Built-in AI assistant included (doesn't steal your coffee).
 */`}
            </div>
            <h1 className="font-mono text-[clamp(22px,4vw,32px)] text-white mb-6">
              Meet. Code. Share. Ask AI.
            </h1>

            {createdCode ? (
              <div className="bg-ide-panel border border-ide-border rounded-md p-7 inline-block text-center">
                <div className="text-xs text-gray-400 mb-2">
                  ROOM CREATED — SHARE THIS CODE
                </div>
                <div className="font-mono text-4xl text-white tracking-[8px] mb-4">
                  {createdCode}
                </div>
                <div className="flex gap-2.5 justify-center">
                  <button
                    className="btn bg-[var(--blue-btn)] text-white border-none px-5 py-2.5 rounded text-sm"
                    onClick={() => navigator.clipboard.writeText(createdCode)}
                  >
                    Copy Code
                  </button>
                  <button
                    className="btn-ghost bg-transparent text-gray-200 border border-ide-border px-5 py-2.5 rounded text-sm"
                    onClick={() => goToSession(createdCode)}
                  >
                    Enter Session
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-3 justify-center flex-wrap">
                <button
                  className="btn bg-[var(--blue-btn)] text-white border-none px-5 py-2.5 rounded text-sm flex items-center gap-2"
                  onClick={startSession}
                  disabled={loading}
                >
                  {loading && <Spinner />}
                  {loading ? "Creating" : "Start Coding Session"}
                </button>
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="Room code"
                  className="bg-transparent border border-ide-border focus:border-blue-500 focus:ring-1 focus:ring-blue-500/50 focus:outline-none transition-colors text-gray-200 px-3.5 py-2.5 rounded font-mono w-[120px]"
                />
                <button
                  className="btn-ghost bg-transparent text-gray-200 border border-ide-border px-5 py-2.5 rounded text-sm flex items-center gap-2"
                  onClick={joinSession}
                  disabled={joinLoading}
                >
                  {joinLoading && <Spinner />}
                  {joinLoading ? "Joining" : "Join Session"}
                </button>
              </div>
            )}
          </div>
        );

      case "features.json":
        return (
          <>
            <div style={{ color: "var(--text-dim)" }}>{`{`}</div>
            <div style={{ paddingLeft: 20 }}>
              <div style={{ color: "var(--text-bright)" }}>
                <span style={{ color: "var(--blue)" }}>"instant_rooms"</span>: {`{`}
              </div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"status"</span>: <span style={{ color: "var(--green-live)" }}>"ready"</span>,
              </div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"description"</span>: <span style={{ color: "var(--orange-str)" }}>"Creates a secure peer room faster than your IDE can index files."</span>
              </div>
              <div style={{ color: "var(--text-bright)", paddingLeft: 0 }}>{`},`}</div>
            </div>
            <div style={{ paddingLeft: 20 }}>
              <div style={{ color: "var(--text-bright)" }}>
                <span style={{ color: "var(--blue)" }}>"av_engine"</span>: {`{`}
              </div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"type"</span>: <span style={{ color: "var(--orange-str)" }}>"webrtc_mesh"</span>,
              </div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"features"</span>: <span style={{ color: "var(--orange-str)" }}>["floating_video_cards", "low_latency_audio", "targeted_window_share"]</span>
              </div>
              <div style={{ color: "var(--text-bright)", paddingLeft: 0 }}>{`},`}</div>
            </div>
            <div style={{ paddingLeft: 20 }}>
              <div style={{ color: "var(--text-bright)" }}>
                <span style={{ color: "var(--blue)" }}>"ide_streaming"</span>: {`{`}
              </div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"optimized_targets"</span>: <span style={{ color: "var(--orange-str)" }}>["Cursor", "VS Code", "Windsurf", "IntelliJ", "Terminal"]</span>
              </div>
              <div style={{ color: "var(--text-bright)", paddingLeft: 0 }}>{`},`}</div>
            </div>
            <div style={{ paddingLeft: 20 }}>
              <div style={{ color: "var(--text-bright)" }}>
                <span style={{ color: "var(--blue)" }}>"ai_copilot"</span>: {`{`}
              </div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"engine"</span>: <span style={{ color: "var(--orange-str)" }}>"OpenRouter / Gemini 2.5 Flash"</span>,
              </div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"capabilities"</span>: <span style={{ color: "var(--orange-str)" }}>[
                  "shared_context_debugging",
                  "collaborative_qa",
                  "Explaining why your code works when it clearly shouldn't",
                  "Nodding along silently during your intense rubber-duck debugging sessions"
                ]</span>
              </div>
              <div style={{ color: "var(--text-bright)", paddingLeft: 0 }}>{`}`}</div>
            </div>
            <div style={{ color: "var(--text-dim)" }}>{`}`}</div>
          </>
        );

      case "SIGNALING.md":
        return (
          <>
            <h2 style={{ fontSize: 17, color: "var(--text-bright)", marginBottom: 14, fontWeight: 400 }}>
              Phase 1: The Introduction (Signaling Server)
            </h2>
            <div style={{ color: "var(--text-main)", marginBottom: 12 }}>
              Because web browsers cannot automatically discover each other over the internet due to security firewalls, they need an intermediary to introduce them. This is where your backend server and the Room Code come in.
            </div>
            <div style={{ color: "var(--text-dim)", marginBottom: 6, paddingLeft: 16 }}>
              <span style={{ color: "var(--blue)" }}>Creating a Room:</span> When the host clicks &quot;Start Coding Session,&quot; the browser contacts your central server via a persistent connection (WebSockets). It registers a unique room ID and tells the server, &quot;I am waiting inside this room.&quot;
            </div>
            <div style={{ color: "var(--text-dim)", marginBottom: 6, paddingLeft: 16 }}>
              <span style={{ color: "var(--blue)" }}>Joining a Room:</span> When the guest types in that code and clicks &quot;Join Session,&quot; their browser tells the server, &quot;Put me in that same room ID.&quot;
            </div>
            <div style={{ color: "var(--text-dim)", marginBottom: 14, paddingLeft: 16 }}>
              <span style={{ color: "var(--blue)" }}>The Handshake:</span> The server notices both users are in the same room. It takes their network configuration details (called SDP and ICE candidates) and swaps them. Once those digital business cards are exchanged, the server steps out of the way completely.
            </div>
            <h2 style={{ fontSize: 17, color: "var(--text-bright)", marginBottom: 14, fontWeight: 400 }}>
              Phase 2: The Direct Pipeline (WebRTC Peer Connection)
            </h2>
            <div style={{ color: "var(--text-main)", marginBottom: 12 }}>
              Now that the two browsers know each other's network addresses, they establish a Peer-to-Peer (P2P) connection. Data travels directly across the internet from one user's computer to the other.
            </div>
            <div style={{ color: "var(--text-dim)", marginBottom: 6, paddingLeft: 16 }}>
              <span style={{ color: "var(--green-live)" }}>1. The Media Stream (Video &amp; Audio):</span> The browser captures the selected window (like your Cursor or VS Code editor) along with the webcam and microphone feeds. These are compressed into media tracks and streamed continuously across the P2P connection.
            </div>
            <div style={{ color: "var(--text-dim)", marginBottom: 14, paddingLeft: 16 }}>
              <span style={{ color: "var(--green-live)" }}>2. The Data Channel (The Clipboard Sync):</span> WebRTC allows you to open a raw text data pipeline alongside the video stream. When the host copies code, the snippet is instantly bundled into a tiny data packet and sent down the raw text pipeline. The guest's browser receives it and immediately updates the UI.
            </div>
          </>
        );

      case "clipboard_daemon.diff":
        return (
          <>
            <div className="text-ide-comment">// Real-time clipboard interception across peers:</div>
            <div style={{ color: "var(--text-dim)", marginTop: 12 }}>@@ -1,15 +1,2 @@</div>
            <div>
              <span style={{ color: "var(--red-leave)" }}>- try {'{'}</span>
            </div>
            <div>
              <span style={{ color: "var(--red-leave)" }}>-   // 400 lines of legacy code that nobody on the team understands</span>
            </div>
            <div>
              <span style={{ color: "var(--red-leave)" }}>-   // if we delete this, the whole database crashes for some reason</span>
            </div>
            <div>
              <span style={{ color: "var(--red-leave)" }}>- {'}'} catch (e) {'{'}</span>
            </div>
            <div>
              <span style={{ color: "var(--red-leave)" }}>-   console.log("shhh, don't tell anyone");</span>
            </div>
            <div>
              <span style={{ color: "var(--red-leave)" }}>- {'}'}</span>
            </div>
            <div>
              <span style={{ color: "var(--green-live)" }}>+ const fixEverything = () =&gt; true; // Fixed by peer!</span>
            </div>
          </>
        );

      case "ai_assistant.chat":
        return (
          <>
            <div>
              <span className="text-[#569cd6]">[User]</span> /ask &quot;Why is my WebRTC connection dropping on network switch?&quot;
            </div>
            <div style={{ marginTop: 10 }}>
              <span className="text-[var(--green-live)]">[PairSpace AI]</span>
            </div>
            <div className="text-ide-comment pl-4">
              // Analyzing your active session context...
            </div>
            <div className="text-ide-comment pl-4">
              // Detected ICE connection state failure.
            </div>
            <div className="text-ide-comment pl-4">
              // Try updating your peer configuration to include a STUN/TURN fallback server:
            </div>
            <div className="mt-2 text-[var(--text-bright)]">
              <span className="text-[#569cd6]">const</span> peerConfiguration = {`{`}
            </div>
            <div className="pl-5 text-[var(--text-bright)]">
              iceServers: [{`{`} urls: <span className="text-[var(--orange-str)]">'stun:stun.l.google.com:19302'</span> {`}`}]
            </div>
            <div className="text-[var(--text-bright)]">{`}`};</div>
          </>
        );

      case "FAQ.md":
        return (
          <>
            <h2 className="font-mono text-2xl text-white mb-7 font-normal">
              Frequently Asked Questions
            </h2>
            {[
              {
                q: "How does the Clipboard Sharing work?",
                a: "It watches your local workspace clipboard (with your permission). When you copy a snippet, it instantly streams it to the room's shared code log without requiring you to manually paste it into a chat.",
              },
              {
                q: "Do I need to install a VS Code / Cursor extension?",
                a: "No installation required. PairSpace runs entirely in the browser using optimized window-targeted screen streams and web RTC.",
              },
              {
                q: "Is this going to become a paid service?",
                a: "No. This is a fun project built for developers. It leverages high-speed free-tier APIs (like OpenRouter/Groq) to keep running costs at zero.",
              },
              {
                q: "Which IDEs are optimized for window streaming?",
                a: "Cursor, VS Code, Windsurf, IntelliJ, and standard terminal emulators are fully supported out of the box.",
              },
            ].map((faq, i) => (
              <div key={i} className="fade-in mb-6">
                <h3 className="font-mono text-[15px] text-white mb-1.5 font-normal">
                  Q: {faq.q}
                </h3>
                <p className="font-mono text-sm text-ide-comment m-0 leading-relaxed whitespace-pre-wrap">
                  {faq.a.split(". ").join(".\n// ").replace(/^/, "// ")}
                </p>
              </div>
            ))}
          </>
        );

      case "keybindings.json":
        return (
          <>
            <div style={{ color: "var(--text-dim)" }}>[</div>
            {[
              { command: "pairspace.toggleMic", key: "Mute / Unmute", shortcut: "Ctrl + D" },
              { command: "pairspace.shareClipboard", key: "Sync Snippet", shortcut: "Ctrl + Shift + C" },
              { command: "pairspace.triggerAI", key: "Ask Assistant", shortcut: "Cmd + K" },
              { command: "pairspace.leaveRoom", key: "Exit Session", shortcut: "Ctrl + Q" },
            ].map((kb, i) => (
              <div key={i} style={{ paddingLeft: 16 }}>
                <div style={{ color: "var(--text-bright)" }}>{`{`}</div>
                <div style={{ paddingLeft: 20 }}>
                  <span style={{ color: "var(--blue)" }}>"command"</span>: <span style={{ color: "var(--orange-str)" }}>"{kb.command}"</span>,
                </div>
                <div style={{ paddingLeft: 20 }}>
                  <span style={{ color: "var(--blue)" }}>"key"</span>: <span style={{ color: "var(--orange-str)" }}>"{kb.key}"</span>,
                </div>
                <div style={{ paddingLeft: 20 }}>
                  <span style={{ color: "var(--blue)" }}>"shortcut"</span>: <span style={{ color: "var(--orange-str)" }}>"{kb.shortcut}"</span>
                </div>
                <div style={{ color: "var(--text-bright)" }}>{`}${i < 3 ? "," : ""}`}</div>
              </div>
            ))}
            <div style={{ paddingLeft: 16 }}>
              <div style={{ color: "var(--text-bright)" }}>{`{`}</div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"command"</span>: <span style={{ color: "var(--orange-str)" }}>"pairspace.panic"</span>,
              </div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"key"</span>: <span style={{ color: "var(--orange-str)" }}>"Close everything before your manager walks past your desk"</span>,
              </div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"shortcut"</span>: <span style={{ color: "var(--orange-str)" }}>"Alt + F4"</span>
              </div>
              <div style={{ color: "var(--text-bright)" }}>{`},`}</div>
            </div>
            <div style={{ paddingLeft: 16 }}>
              <div style={{ color: "var(--text-bright)" }}>{`{`}</div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"command"</span>: <span style={{ color: "var(--orange-str)" }}>"pairspace.pray"</span>,
              </div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"key"</span>: <span style={{ color: "var(--orange-str)" }}>"Make the code compile through sheer willpower"</span>,
              </div>
              <div style={{ paddingLeft: 20 }}>
                <span style={{ color: "var(--blue)" }}>"shortcut"</span>: <span style={{ color: "var(--orange-str)" }}>"Ctrl + Shift + P"</span>
              </div>
              <div style={{ color: "var(--text-bright)" }}>{`}`}</div>
            </div>
            <div style={{ color: "var(--text-dim)" }}>]</div>
          </>
        );

      case "status.sh":
        return (
          <>
            <div className="text-ide-comment">$ pairspace --health-check</div>
            <div className="text-[var(--green-live)] mt-1">
              <span className="text-[var(--green-live)]">[OK]</span> Signaling Server: Connected (0.12ms latency)
            </div>
            <div className="text-[var(--green-live)]">
              <span className="text-[var(--green-live)]">[OK]</span> AI Provider Link: OpenRouter API Tier Operational
            </div>
            <div className="text-[var(--green-live)]">
              <span className="text-[var(--green-live)]">[OK]</span> Rubber Duck: Listening intently
            </div>
            <div className="text-[var(--green-live)]">
              <span className="text-[var(--green-live)]">[OK]</span> Imposter Syndrome: Successfully suppressed for now
            </div>
            <div className="text-[var(--green-live)]">
              <span className="text-[var(--green-live)]">[OK]</span> Brain-to-Caffeine Ratio: Optimal (84% capacity)
            </div>
            <div className="text-ide-comment mt-2">
              // System load minimal. Ready for compilation.
            </div>
          </>
        );

      case "CREDITS.md":
        return (
          <>
            <h2 className="text-lg text-white mb-4 font-normal">
              Contributors & Credits
            </h2>
            <h3 className="text-sm text-white mb-1.5 font-normal">
              Developed By
            </h3>
            <div className="text-ide-comment mb-1">
              // Designed and programmed as a weekend hack for developers who live in the terminal.
            </div>
            <div className="text-gray-200 mb-0.5">
              <span className="text-[#569cd6]">*</span> Lead Engineer: <span className="text-[var(--orange-str)]">Vihanga</span>
            </div>
            <div className="text-gray-200 mb-[18px]">
              <span className="text-[#569cd6]">*</span> GitHub: <a href="https://github.com/vihanga-nimsara" target="_blank" rel="noopener noreferrer" className="text-[#569cd6]">https://github.com/vihanga-nimsara</a>
            </div>
            <h3 className="text-sm text-white mb-1.5 font-normal">
              Project Credits & Acknowledgments
            </h3>
            <div className="text-ide-comment mb-2">
              // Built on top of amazing open-source projects and infrastructure:
            </div>
            <div className="text-gray-200 mb-0.5">
              <span className="text-[#569cd6]">*</span> Fonts: SF Mono (courtesy of the supercomputra/SF-Mono-Font repository)
            </div>
            <div className="text-gray-200 mb-0.5">
              <span className="text-[#569cd6]">*</span> AI Routing: Powered completely by OpenRouter's free API routing tier
            </div>
            <div className="text-gray-200 mb-0.5">
              <span className="text-[#569cd6]">*</span> Core Stack: Next.js, WebRTC mesh networking, and custom CSS
            </div>
            <div className="text-gray-200 mb-0.5">
              <span className="text-[#569cd6]">*</span> Inspiration: Visual layout structures adapted from jules.google
            </div>
          </>
        );

      case "PRIVACY.md":
        return (
          <div className="space-y-4 font-mono text-xs md:text-sm text-gray-300 leading-relaxed">
            <div className="text-ide-comment">
              // [SECURITY_MANIFESTO] // Ephemeral Data Layer Active<br />
              // (🔒) Status: 100% Stateless &amp; Encrypted
            </div>

            <div className="border-b border-ide-border pb-2">
              <div className="text-white font-semibold mb-1">
                <span className="text-blue-400">Zero Server Storage</span>
              </div>
              <div>
                We never record, store, or intercept your text snippets, clipboard streams, or chat messages. Everything travels{" "}
                <code className="text-white bg-[#1c1f26] px-1.5 py-0.5 rounded text-[11px] md:text-xs">WebRTC Peer-to-Peer</code>{" "}
                directly between clients. The signaling server only brokers connection metadata — it never sees your payload.
              </div>
            </div>

            <div className="border-b border-ide-border pb-2">
              <div className="text-white font-semibold mb-1">
                <span className="text-blue-400">No Media Archiving</span>
              </div>
              <div>
                Audio and video streams are completely volatile. We have{" "}
                <code className="text-white bg-[#1c1f26] px-1.5 py-0.5 rounded text-[11px] md:text-xs">zero recording capabilities</code>{" "}
                — no frames, no buffers, no replay. Once the stream stops, the data ceases to exist.
              </div>
            </div>

            <div className="border-b border-ide-border pb-2">
              <div className="text-white font-semibold mb-1">
                <span className="text-blue-400">Instant Volatility (Tab-Close Wipe)</span>
              </div>
              <div>
                The moment a peer closes their browser tab, their active session data, clipboard history, and{" "}
                <code className="text-white bg-[#1c1f26] px-1.5 py-0.5 rounded text-[11px] md:text-xs">Memory-Only Buffer</code>{" "}
                are instantly purged and destroyed. No residual artifacts survive the{" "}
                <code className="text-white bg-[#1c1f26] px-1.5 py-0.5 rounded text-[11px] md:text-xs">Tab-Close Wipe</code> cycle.
              </div>
            </div>

            <div className="border-b border-ide-border pb-2">
              <div className="text-white font-semibold mb-1">
                <span className="text-blue-400">Zero Cache Policy</span>
              </div>
              <div>
                We do not write persistent caches, cookies, or logs to disk. Your session only exists in temporary application runtime memory. No tracking, no telemetry, no fingerprinting.
              </div>
            </div>

            <div className="text-ide-comment pt-2">
              // TL;DR: Trust the math, not us. The architecture enforces privacy by design — there is simply nowhere for your data to land.
            </div>
          </div>
        );

      default:
        return null;
    }
  }

  return (
    <main className="relative min-h-screen bg-[#0a0b0d]">
      <video autoPlay loop muted playsInline className="fixed inset-0 w-full h-full object-cover">
        <source src="/autumn-rain-pixel-moewalls-com.mp4" type="video/mp4" />
      </video>
      <div className={`fixed inset-0 bg-[#0a0b0d]/70 z-0 transition-all duration-500 ${scrolled ? "backdrop-blur-md" : "backdrop-blur-none"}`} />

      <div className="relative z-10 max-w-5xl mx-auto py-12 px-4">
        <div className="bg-ide-panel border border-ide-border shadow-[0_30px_60px_-15px_rgba(0,0,0,0.8)] overflow-hidden" style={{ height: "calc(100vh - 160px)", maxHeight: 720 }}>
          {/* titlebar */}
          <div className="bg-ide-chrome px-5 py-2.5 border-b border-ide-border flex items-center justify-between font-mono text-xs text-gray-400 select-none">
            <span>PairSpace — {activeFile}</span>
            <div className="flex items-center gap-2.5">
              <LiveTime />
              <button className="btn-ghost bg-transparent text-gray-400 border-none px-2 py-[3px] rounded text-[11px]" onClick={() => router.push("/history")}>History</button>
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

      {navigating && (
        <div className="fixed inset-0 z-50 bg-[#0a0b0d]/80 backdrop-blur-sm flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <Spinner />
            <span className="font-mono text-xs text-ide-comment animate-pulse">Entering session\u2026</span>
          </div>
        </div>
      )}
    </main>
  );
}
