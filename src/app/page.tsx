"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Placeholder until real auth (Clerk / Better Auth) is wired in — see README.
const DEMO_HOST_ID = "demo-user";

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
    router.push(`/session/${code}`);
  }

  function joinSession() {
    if (joinCode.trim()) router.push(`/session/${joinCode.trim().toLowerCase()}`);
  }

  return (
    <main className="ide-shell">
      <div className="titlebar">
        <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>PairSpace — home.tsx</span>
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
    </main>
  );
}
