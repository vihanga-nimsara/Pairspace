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

type WsMessage =
  | { type: "room:participants"; participants: [string, Omit<Participant, "socketId">][] }
  | { type: "room:host"; hostId: string }
  | { type: "room:system"; text: string }
  | { type: "room:kicked" }
  | { type: "chat:new"; name: string; text: string; timestamp: number }
  | { type: "clipboard:new"; name: string; code: string; language?: string; timestamp: number }
  | { type: "cursor:update"; name: string; line: number; file: string }
  | { type: "webrtc:signal"; from: string; signal: any };

function getWsUrl() {
  if (typeof window === "undefined") return "";
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/api/ws`;
}

export function useRoomSocket(roomId: string, name: string, isHost: boolean) {
  const wsRef = useRef<WebSocket | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<(ChatMessage | SystemMessage | AiMessage)[]>([]);
  const [clipboardFeed, setClipboardFeed] = useState<ClipboardShare[]>([]);
  const [hostId, setHostId] = useState<string | null>(null);
  const [kicked, setKicked] = useState(false);

  useEffect(() => {
    if (!name) return;

    function connect() {
      const ws = new WebSocket(getWsUrl());
      wsRef.current = ws;

      ws.addEventListener("open", () => {
        ws.send(JSON.stringify({ type: "room:join", roomId, name, isHost }));
      });

      ws.addEventListener("message", (event) => {
        let msg: WsMessage;
        try { msg = JSON.parse(event.data); } catch { return; }

        switch (msg.type) {
          case "room:participants":
            setParticipants(msg.participants.map(([socketId, p]) => ({ socketId, ...p })));
            break;
          case "room:host":
            setHostId(msg.hostId);
            break;
          case "room:system":
            setMessages((prev) => [...prev, { text: msg.text, timestamp: Date.now(), system: true }]);
            break;
          case "room:kicked":
            setKicked(true);
            ws.close();
            break;
          case "chat:new":
            setMessages((prev) => [...prev, msg]);
            break;
          case "clipboard:new":
            setClipboardFeed((prev) => [msg, ...prev]);
            break;
        }
      });

      ws.addEventListener("close", () => {
        // reconnect after 2s
        setTimeout(connect, 2000);
      });
    }

    connect();

    return () => {
      if (wsRef.current) {
        wsRef.current.send(JSON.stringify({ type: "room:leave" }));
        wsRef.current.close();
      }
    };
  }, [roomId, name, isHost]);

  const sendMessage = useCallback((text: string) => {
    wsRef.current?.send(JSON.stringify({ type: "chat:message", roomId, name, text }));
  }, [roomId, name]);

  const shareClipboard = useCallback((code: string, language?: string) => {
    wsRef.current?.send(JSON.stringify({ type: "clipboard:share", roomId, name, code, language }));
  }, [roomId, name]);

  const addAiMessage = useCallback((text: string) => {
    setMessages((prev) => [...prev, { name: "PairSpace AI", text, timestamp: Date.now(), ai: true }]);
  }, []);

  const kickParticipant = useCallback((targetId: string) => {
    wsRef.current?.send(JSON.stringify({ type: "admin:kick", targetId }));
  }, []);

  const transferHost = useCallback((targetId: string) => {
    wsRef.current?.send(JSON.stringify({ type: "admin:transfer", targetId }));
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
