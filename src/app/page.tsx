"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

const DEMO_HOST_ID = "demo-user";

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
  const [joinCode, setJoinCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [createdCode, setCreatedCode] = useState<string | null>(null);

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
    sessionStorage.setItem("pairspace_host", code);
    router.push(`/session/${code}`);
  }

  function joinSession() {
    if (joinCode.trim()) router.push(`/session/${joinCode.trim().toLowerCase()}`);
  }

  return (
    <main className="ide-shell">
      <div className="titlebar" style={{ justifyContent: "space-between" }}>
        <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>PairSpace — home.tsx</span>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <LiveTime />
          <button className="btn-ghost" onClick={() => router.push("/history")} style={{ background: "transparent", color: "var(--text-dim)", border: "none", padding: "3px 8px", borderRadius: 3, fontSize: 11 }}>
            History
          </button>
        </div>
      </div>

      <div style={{ padding: "70px 40px", textAlign: "center" }}>
        <p style={{ color: "var(--green-comment)", fontFamily: "var(--font-mono)", marginBottom: 18 }}>
          // Pair programming, reimagined for people who live in an editor.
        </p>
        <h1
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "clamp(22px, 4vw, 32px)",
            color: "var(--text-bright)",
            marginBottom: 24,
          }}
        >
          Meet. Code. Share. Ask AI.
        </h1>

        {createdCode ? (
          <div
            style={{
              background: "var(--bg-sidebar)",
              border: "1px solid var(--border)",
              borderRadius: 6,
              padding: "28px 32px",
              display: "inline-block",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 8 }}>
              ROOM CREATED — SHARE THIS CODE
            </div>
            <div
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: 40,
                color: "var(--text-bright)",
                letterSpacing: 8,
                marginBottom: 16,
              }}
            >
              {createdCode}
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <button
                className="btn"
                onClick={() => {
                  navigator.clipboard.writeText(createdCode);
                }}
                style={{
                  background: "var(--blue-btn)",
                  color: "#fff",
                  border: "none",
                  padding: "10px 20px",
                  borderRadius: 3,
                  fontSize: 14,
                }}
              >
                Copy Code
              </button>
              <button
                className="btn-ghost"
                onClick={() => goToSession(createdCode)}
                style={{
                  background: "transparent",
                  color: "var(--text-main)",
                  border: "1px solid var(--border)",
                  padding: "10px 20px",
                  borderRadius: 3,
                  fontSize: 14,
                }}
              >
                Enter Session
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button
              className="btn"
              onClick={startSession}
              disabled={loading}
              style={{
                background: "var(--blue-btn)",
                color: "#fff",
                border: "none",
                padding: "10px 20px",
                borderRadius: 3,
                fontSize: 14,
              }}
            >
              {loading ? "Creating…" : "Start Coding Session"}
            </button>

            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Room code"
              style={{
                background: "var(--bg-editor)",
                border: "1px solid var(--border)",
                color: "var(--text-main)",
                padding: "10px 14px",
                borderRadius: 3,
                fontFamily: "var(--font-mono)",
                width: 120,
              }}
            />
            <button
              className="btn-ghost"
              onClick={joinSession}
              style={{
                background: "transparent",
                color: "var(--text-main)",
                border: "1px solid var(--border)",
                padding: "10px 20px",
                borderRadius: 3,
                fontSize: 14,
              }}
            >
              Join Session
            </button>
          </div>
        )}
      </div>

      {/* features.json */}
      <div style={{ borderTop: "1px solid #000" }}>
        <div className="titlebar">
          <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>PairSpace — features.json</span>
        </div>
        <div style={{ padding: "28px 36px", background: "var(--bg-editor)", fontFamily: "var(--font-mono)", fontSize: 13, lineHeight: 1.7 }}>
          <div style={{ color: "var(--text-dim)" }}>{`{`}</div>
          <div style={{ paddingLeft: 20 }}>
            <div style={{ color: "var(--text-bright)" }}>
              <span style={{ color: "var(--blue)" }}>"instant_rooms"</span>: {`{`}
            </div>
            <div style={{ paddingLeft: 20 }}>
              <span style={{ color: "var(--blue)" }}>"status"</span>: <span style={{ color: "var(--green-live)" }}>"ready"</span>,
            </div>
            <div style={{ paddingLeft: 20 }}>
              <span style={{ color: "var(--blue)" }}>"description"</span>: <span style={{ color: "var(--orange-str)" }}>"Zero-config workspace. One click to create a secure, shareable peer room."</span>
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
              <span style={{ color: "var(--blue)" }}>"capabilities"</span>: <span style={{ color: "var(--orange-str)" }}>["shared_context_debugging", "collaborative_qa"]</span>
            </div>
            <div style={{ color: "var(--text-bright)", paddingLeft: 0 }}>{`}`}</div>
          </div>
          <div style={{ color: "var(--text-dim)" }}>{`}`}</div>
        </div>
      </div>

      {/* SIGNALING.md */}
      <div style={{ borderTop: "1px solid #000" }}>
        <div className="titlebar">
          <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>PairSpace — SIGNALING.md</span>
        </div>
        <div style={{ padding: "28px 36px", background: "var(--bg-editor)", fontFamily: "var(--font-mono)", fontSize: 13, lineHeight: 1.7 }}>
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
        </div>
      </div>

      {/* clipboard_daemon.diff */}
      <div style={{ borderTop: "1px solid #000" }}>
        <div className="titlebar">
          <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>git diff — clipboard_daemon.diff</span>
        </div>
        <div style={{ padding: "28px 36px", background: "#0d0d0d", fontFamily: "var(--font-mono)", fontSize: 13.5, lineHeight: 1.8 }}>
          <div style={{ color: "var(--green-comment)" }}>// Real-time clipboard interception across peers:</div>
          <div style={{ marginTop: 8 }}>
            <span style={{ color: "var(--red-leave)" }}>- User_A (Local): Ctrl+C / Cmd+C copied a buggy function.</span>
          </div>
          <div>
            <span style={{ color: "var(--green-live)" }}>+ User_B (Remote): Automatically received snippet in workspace sync log.</span>
          </div>
          <div style={{ color: "var(--text-dim)", marginTop: 12 }}>@@ -1,4 +1,4 @@</div>
          <div>
            <span style={{ color: "var(--red-leave)" }}>- function calculateTotal() {`{`} return price + tax {`}`} // Bug: reference error</span>
          </div>
          <div>
            <span style={{ color: "var(--green-live)" }}>+ function calculateTotal(price, tax) {`{`} return price + tax {`}`} // Fixed by peer!</span>
          </div>
        </div>
      </div>

      {/* ai_assistant.chat */}
      <div style={{ borderTop: "1px solid #000" }}>
        <div className="titlebar">
          <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>PairSpace — ai_assistant.chat</span>
        </div>
        <div style={{ padding: "28px 36px", background: "var(--bg-editor)", fontFamily: "var(--font-mono)", fontSize: 13.5, lineHeight: 1.8 }}>
          <div>
            <span style={{ color: "var(--blue)" }}>[User]</span> /ask &quot;Why is my WebRTC connection dropping on network switch?&quot;
          </div>
          <div style={{ marginTop: 10 }}>
            <span style={{ color: "var(--green-live)" }}>[PairSpace AI]</span>
          </div>
          <div style={{ color: "var(--green-comment)", paddingLeft: 16 }}>
            // Analyzing your active session context...
          </div>
          <div style={{ color: "var(--green-comment)", paddingLeft: 16 }}>
            // Detected ICE connection state failure.
          </div>
          <div style={{ color: "var(--green-comment)", paddingLeft: 16 }}>
            // Try updating your peer configuration to include a STUN/TURN fallback server:
          </div>
          <div style={{ marginTop: 8, color: "var(--text-bright)" }}>
            <span style={{ color: "var(--blue)" }}>const</span> peerConfiguration = {`{`}
          </div>
          <div style={{ paddingLeft: 20, color: "var(--text-bright)" }}>
            iceServers: [{`{`} urls: <span style={{ color: "var(--orange-str)" }}>'stun:stun.l.google.com:19302'</span> {`}`}]
          </div>
          <div style={{ color: "var(--text-bright)" }}>{`}`};</div>
        </div>
      </div>

      {/* FAQ.md */}
      <div style={{ borderTop: "1px solid #000" }}>
        <div className="titlebar">
          <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>PairSpace — FAQ.md</span>
        </div>
        <div style={{ padding: "32px 40px", background: "var(--bg-editor)" }}>
          <h2 style={{ fontFamily: "var(--font-mono)", fontSize: 22, color: "var(--text-bright)", marginBottom: 28, fontWeight: 400 }}>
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
            <div key={i} className="fade-in" style={{ marginBottom: 24 }}>
              <h3 style={{ fontFamily: "var(--font-mono)", fontSize: 15, color: "var(--text-bright)", marginBottom: 6, fontWeight: 400 }}>
                Q: {faq.q}
              </h3>
              <p style={{ fontFamily: "var(--font-mono)", fontSize: 13.5, color: "var(--green-comment)", margin: 0, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                {faq.a.split(". ").join(".\n// ").replace(/^/, "// ")}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* keybindings.json */}
      <div style={{ borderTop: "1px solid #000" }}>
        <div className="titlebar">
          <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>PairSpace — keybindings.json</span>
        </div>
        <div style={{ padding: "28px 36px", background: "var(--bg-editor)", fontFamily: "var(--font-mono)", fontSize: 13, lineHeight: 1.8 }}>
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
          <div style={{ color: "var(--text-dim)" }}>]</div>
        </div>
      </div>

      {/* status.sh */}
      <div style={{ borderTop: "1px solid #000" }}>
        <div className="titlebar">
          <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>terminal — status.sh</span>
        </div>
        <div style={{ padding: "24px 32px", background: "#0a0a0a", fontFamily: "var(--font-mono)", fontSize: 13.5, lineHeight: 1.8 }}>
          <div style={{ color: "var(--green-comment)" }}>$ pairspace --health-check</div>
          <div style={{ color: "var(--green-live)", marginTop: 4 }}>
            <span style={{ color: "var(--green-live)" }}>[OK]</span> Signaling Server: Connected (0.12ms latency)
          </div>
          <div style={{ color: "var(--green-live)" }}>
            <span style={{ color: "var(--green-live)" }}>[OK]</span> AI Provider Link: OpenRouter API Tier Operational
          </div>
          <div style={{ color: "var(--green-live)" }}>
            <span style={{ color: "var(--green-live)" }}>[OK]</span> Room Capacity: Active sessions stable
          </div>
          <div style={{ color: "var(--green-comment)", marginTop: 8 }}>
            // System load minimal. Ready for compilation.
          </div>
        </div>
      </div>

      {/* CREDITS.md */}
      <div style={{ borderTop: "1px solid #000" }}>
        <div className="titlebar">
          <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>PairSpace — CREDITS.md</span>
        </div>
        <div style={{ padding: "28px 36px", background: "var(--bg-editor)", fontFamily: "var(--font-mono)", fontSize: 13.5, lineHeight: 1.8 }}>
          <h2 style={{ fontSize: 18, color: "var(--text-bright)", marginBottom: 16, fontWeight: 400 }}>
            Contributors & Credits
          </h2>
          <h3 style={{ fontSize: 14, color: "var(--text-bright)", marginBottom: 6, fontWeight: 400 }}>
            Developed By
          </h3>
          <div style={{ color: "var(--green-comment)", marginBottom: 4 }}>
            // Designed and programmed as a weekend hack for developers who live in the terminal.
          </div>
          <div style={{ color: "var(--text-main)", marginBottom: 2 }}>
            <span style={{ color: "var(--blue)" }}>*</span> Lead Engineer: <span style={{ color: "var(--orange-str)" }}>Vihanga</span>
          </div>
          <div style={{ color: "var(--text-main)", marginBottom: 18 }}>
            <span style={{ color: "var(--blue)" }}>*</span> GitHub: <a href="https://github.com/vihanga-nimsara" target="_blank" rel="noopener noreferrer" style={{ color: "var(--blue)" }}>https://github.com/vihanga-nimsara</a>
          </div>
          <h3 style={{ fontSize: 14, color: "var(--text-bright)", marginBottom: 6, fontWeight: 400 }}>
            Project Credits & Acknowledgments
          </h3>
          <div style={{ color: "var(--green-comment)", marginBottom: 8 }}>
            // Built on top of amazing open-source projects and infrastructure:
          </div>
          <div style={{ color: "var(--text-main)", marginBottom: 2 }}>
            <span style={{ color: "var(--blue)" }}>*</span> Fonts: SF Mono (courtesy of the supercomputra/SF-Mono-Font repository)
          </div>
          <div style={{ color: "var(--text-main)", marginBottom: 2 }}>
            <span style={{ color: "var(--blue)" }}>*</span> AI Routing: Powered completely by OpenRouter's free API routing tier
          </div>
          <div style={{ color: "var(--text-main)", marginBottom: 2 }}>
            <span style={{ color: "var(--blue)" }}>*</span> Core Stack: Next.js, WebRTC mesh networking, and custom CSS
          </div>
          <div style={{ color: "var(--text-main)", marginBottom: 2 }}>
            <span style={{ color: "var(--blue)" }}>*</span> Inspiration: Visual layout structures adapted from jules.google
          </div>
        </div>
      </div>

      {/* Footer: IDE Status Bar */}
      <div style={{ background: "var(--blue-status)", height: 24, display: "flex", alignItems: "center", padding: "0 12px", fontSize: 11.5, color: "#fff", fontFamily: "var(--font-ui)", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>🛠️ main</span>
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>PairSpace v1.0.0 (MVP)</span>
        </div>
        <div style={{ color: "rgba(255,255,255,0.7)" }}>// Built for hackers who live in the terminal.</div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span>Ln 1, Col 1</span>
          <span>Spaces: 2</span>
          <span>UTF-8</span>
          <span>TypeScript JSX</span>
        </div>
      </div>
    </main>
  );
}
