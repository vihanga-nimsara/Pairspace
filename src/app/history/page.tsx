"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

type RoomEntry = {
  code: string;
  hostName: string;
  createdAt: string;
  endedAt: string | null;
  participantCount: number;
  shareCount: number;
};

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

export default function HistoryPage() {
  const router = useRouter();
  const [rooms, setRooms] = useState<RoomEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/rooms/history")
      .then((r) => r.json())
      .then((data) => {
        setRooms(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  function joinRoom(code: string) {
    router.push(`/session/${code}`);
  }

  return (
    <main className="ide-shell">
      <div className="titlebar" style={{ justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 12.5, color: "var(--text-dim)" }}>
            PairSpace — history.tsx
          </span>
          <button className="btn-ghost" onClick={() => router.push("/")} style={{ background: "transparent", color: "var(--text-dim)", border: "none", padding: "3px 8px", borderRadius: 3, fontSize: 11 }}>
            Back
          </button>
        </div>
        <LiveTime />
      </div>

      <div style={{ padding: 24 }}>
        <h2 style={{ fontFamily: "var(--font-mono)", fontSize: 18, color: "var(--text-bright)", marginBottom: 20 }}>
          Session History
        </h2>

        {loading ? (
          <div style={{ color: "var(--text-dim)", fontSize: 13 }}>Loading…</div>
        ) : rooms.length === 0 ? (
          <div style={{ color: "var(--text-dim)", fontSize: 13, fontFamily: "var(--font-mono)" }}>
            // No sessions yet. Start one from the home page.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {rooms.map((room) => (
              <div
                key={room.code}
                className="fade-in"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  background: "var(--bg-sidebar)",
                  border: "1px solid var(--border)",
                  borderRadius: 4,
                  padding: "12px 16px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 18, color: "var(--text-bright)", letterSpacing: 3 }}>{room.code}</span>
                  <div style={{ fontSize: 12, color: "var(--text-dim)" }}>
                    <div>Host: {room.hostName}</div>
                    <div>{new Date(room.createdAt).toLocaleDateString()} {new Date(room.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-dim)", display: "flex", gap: 12 }}>
                    <span>{room.participantCount} participants</span>
                    <span>{room.shareCount} shares</span>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {room.endedAt ? (
                    <span style={{ fontSize: 11, color: "var(--red-leave)" }}>Ended</span>
                  ) : (
                    <span style={{ fontSize: 11, color: "var(--green-live)" }}>
                      <span className="status-dot green" />Active
                    </span>
                  )}
                  <button className="btn" onClick={() => joinRoom(room.code)} style={{ background: "var(--blue-btn)", color: "#fff", border: "none", padding: "6px 14px", borderRadius: 3, fontSize: 12 }}>
                    Join
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
