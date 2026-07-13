"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { ChatMessage, ClipboardShare, Participant } from "@/types";

export type SystemMessage = {
  text: string;
  timestamp: number;
  system: true;
};

export type AiMessage = {
  name: string;
  text: string;
  timestamp: number;
  ai: true;
};

type SseData =
  | { type: "room:participants"; participants: [string, Omit<Participant, "socketId">][] }
  | { type: "room:host"; hostId: string }
  | { type: "room:system"; text: string }
  | { type: "room:kicked" }
  | { type: "chat:new"; name: string; text: string; timestamp: number }
  | { type: "clipboard:new"; name: string; code: string; language?: string; timestamp: number }
  | { type: "cursor:update"; name: string; line: number; file: string }
  | { type: "ping" };

let clientId = "";
function getClientId() {
  if (!clientId) clientId = crypto.randomUUID();
  return clientId;
}

function post(msg: Record<string, unknown>) {
  fetch("/api/ws", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(msg),
  }).catch(() => {});
}

export function useRoomSocket(roomId: string, name: string, isHost: boolean) {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<(ChatMessage | SystemMessage | AiMessage)[]>([]);
  const [clipboardFeed, setClipboardFeed] = useState<ClipboardShare[]>([]);
  const [hostId, setHostId] = useState<string | null>(null);
  const [kicked, setKicked] = useState(false);
  const joinedRef = useRef(false);

  useEffect(() => {
    if (!name) return;

    const cid = getClientId();

    // Connect SSE stream
    const es = new EventSource(`/api/ws?roomId=${roomId}&clientId=${cid}`);

    es.addEventListener("message", (event) => {
      let data: SseData;
      try { data = JSON.parse(event.data); } catch { return; }

      if (data.type === "ping") return;

      switch (data.type) {
        case "room:participants":
          setParticipants(data.participants.map(([socketId, p]) => ({ socketId, ...p })));
          break;
        case "room:host":
          setHostId(data.hostId);
          break;
        case "room:system":
          setMessages((prev) => [...prev, { text: data.text, timestamp: Date.now(), system: true }]);
          break;
        case "room:kicked":
          setKicked(true);
          es.close();
          break;
        case "chat:new":
          setMessages((prev) => [...prev, data]);
          break;
        case "clipboard:new":
          setClipboardFeed((prev) => [data, ...prev]);
          break;
      }
    });

    es.addEventListener("open", () => {
      // Send room:join once connected
      if (!joinedRef.current) {
        joinedRef.current = true;
        post({ type: "room:join", roomId, name, isHost, clientId: cid });
      }
    });

    return () => {
      post({ type: "room:leave", clientId: cid });
      es.close();
    };
  }, [roomId, name, isHost]);

  const sendMessage = useCallback((text: string) => {
    post({ type: "chat:message", roomId, name, text, clientId: getClientId() });
  }, [roomId, name]);

  const shareClipboard = useCallback((code: string, language?: string) => {
    post({ type: "clipboard:share", roomId, name, code, language, clientId: getClientId() });
  }, [roomId, name]);

  const addAiMessage = useCallback((text: string) => {
    setMessages((prev) => [...prev, { name: "PairSpace AI", text, timestamp: Date.now(), ai: true }]);
  }, []);

  const kickParticipant = useCallback((targetId: string) => {
    post({ type: "admin:kick", targetId, clientId: getClientId() });
  }, []);

  const transferHost = useCallback((targetId: string) => {
    post({ type: "admin:transfer", targetId, clientId: getClientId() });
  }, []);

  return {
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
  };
}
