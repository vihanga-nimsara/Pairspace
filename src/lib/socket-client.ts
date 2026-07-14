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

export type SignalEvent = {
  type: string;
  from: string;
  data: any;
};

type SseData =
  | { type: "room:participants"; participants: [string, Omit<Participant, "socketId">][] }
  | { type: "room:host"; hostId: string }
  | { type: "room:system"; text: string }
  | { type: "room:kicked" }
  | { type: "chat:new"; name: string; text: string; timestamp: number }
  | { type: "clipboard:new"; name: string; code: string; language?: string; timestamp: number }
  | { type: "cursor:update"; name: string; line: number; file: string }
  | { type: "ping" }
  | { type: "room:ended" }
  | { type: "signal:offer"; from: string; data: any }
  | { type: "signal:answer"; from: string; data: any }
  | { type: "signal:ice"; from: string; data: any };

function getClientId() {
  let id = sessionStorage.getItem("pairspace_cid");
  if (!id) { id = crypto.randomUUID(); sessionStorage.setItem("pairspace_cid", id); }
  return id;
}

export function useRoomSocket(roomId: string, name: string, isHost: boolean) {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<(ChatMessage | SystemMessage | AiMessage)[]>([]);
  const [clipboardFeed, setClipboardFeed] = useState<ClipboardShare[]>([]);
  const [hostId, setHostId] = useState<string | null>(null);
  const [kicked, setKicked] = useState(false);
  const [signalVersion, setSignalVersion] = useState(0);
  const [syncVer, setSyncVer] = useState(0);
  const signalQueueRef = useRef<SignalEvent[]>([]);
  const esRef = useRef<EventSource | null>(null);
  const cidRef = useRef("");
  const lastMsgIdRef = useRef(0);

  const syncMessages = useCallback(async () => {
    try {
      const res = await fetch(`/api/ws?sync=true&roomId=${roomId}&sinceId=${lastMsgIdRef.current}`, { cache: "no-store" });
      const data = await res.json() as { messages: any[] };
      if (data.messages && data.messages.length > 0) {
        setMessages((prev) => {
          const existing = new Set(prev.map((m: any) => m.id).filter(Boolean));
          const fresh = data.messages.filter((m: any) => m.id && !existing.has(m.id));
          if (fresh.length === 0) return prev;
          for (const m of fresh) {
            if (m.id > lastMsgIdRef.current) lastMsgIdRef.current = m.id;
          }
          return [...prev, ...fresh];
        });
        setSyncVer((v) => v + 1);
      }
    } catch (e) {
      console.error("syncMessages error", e);
    }
  }, [roomId]);

  useEffect(() => {
    if (!name) return;

    const cid = getClientId();
    cidRef.current = cid;
    const es = new EventSource(`/api/ws?roomId=${roomId}&clientId=${cid}&name=${encodeURIComponent(name)}&isHost=${isHost}`);
    esRef.current = es;

    es.addEventListener("message", (event) => {
      let data: SseData;
      try { data = JSON.parse(event.data); } catch { console.warn("SSE parse error:", event.data); return; }

      if (data.type === "ping") return;

      if (data.type.startsWith("signal:")) {
        const sig = data as any;
        signalQueueRef.current.push({ type: sig.type, from: sig.from, data: sig.data });
        setSignalVersion((v) => v + 1);
        return;
      }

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
        case "room:ended":
          setKicked(true);
          es.close();
          break;
        case "chat:new":
          if ((data as any).id && (data as any).id > lastMsgIdRef.current) lastMsgIdRef.current = (data as any).id;
          setMessages((prev) => [...prev, data]);
          break;
        case "clipboard:new":
          setClipboardFeed((prev) => [data, ...prev]);
          break;
      }
    });

    return () => {
      es.close();
      esRef.current = null;
    };
  }, [roomId, name, isHost]);

  // Periodic polling fallback (works even across isolated Edge instances)
  useEffect(() => {
    if (!name) return;
    syncMessages();
    const id = setInterval(syncMessages, 3000);
    return () => clearInterval(id);
  }, [name, syncMessages]);

  const sendMessage = useCallback((text: string) => {
    fetch("/api/ws", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "chat:message", roomId, name, text }) }).catch((err) => console.error("sendMessage fetch error", err));
  }, [roomId, name]);

  const shareClipboard = useCallback((code: string, language?: string) => {
    fetch("/api/ws", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "clipboard:share", roomId, name, code, language }) }).catch(() => {});
  }, [roomId, name]);

  const addAiMessage = useCallback((text: string) => {
    setMessages((prev) => [...prev, { name: "PairSpace AI", text, timestamp: Date.now(), ai: true }]);
  }, []);

  const kickParticipant = useCallback((targetId: string) => {
    fetch("/api/ws", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "admin:kick", targetId }) }).catch(() => {});
  }, []);

  const transferHost = useCallback((targetId: string) => {
    fetch("/api/ws", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "admin:transfer", targetId }) }).catch(() => {});
  }, []);

  const leaveRoom = useCallback(() => {
    const cid = cidRef.current;
    if (!cid) return;
    fetch("/api/ws", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "room:leave", roomId, clientId: cid }) }).catch(() => {});
  }, [roomId]);

  const sendSignal = useCallback((signalType: string, data: any) => {
    const cid = cidRef.current;
    fetch("/api/ws", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: signalType, roomId, from: cid, data }) }).catch(() => {});
  }, [roomId]);

  const drainSignalQueue = useCallback(() => {
    const events = signalQueueRef.current.slice();
    signalQueueRef.current = [];
    return events;
  }, []);

  return {
    participants, messages, clipboardFeed, hostId, kicked, syncVer,
    sendMessage, shareClipboard, addAiMessage, kickParticipant, transferHost, leaveRoom,
    signalVersion, drainSignalQueue, sendSignal, syncMessages,
  };
}
