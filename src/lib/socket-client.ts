"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { io, Socket } from "socket.io-client";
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

export function useRoomSocket(roomId: string, name: string, isHost: boolean) {
  const socketRef = useRef<Socket | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<(ChatMessage | SystemMessage | AiMessage)[]>([]);
  const [clipboardFeed, setClipboardFeed] = useState<ClipboardShare[]>([]);
  const [hostId, setHostId] = useState<string | null>(null);
  const [kicked, setKicked] = useState(false);

  useEffect(() => {
    const socket = io({ path: "/socket.io" });
    socketRef.current = socket;

    socket.emit("room:join", { roomId, name, isHost });

    socket.on("room:participants", (entries: [string, Omit<Participant, "socketId">][]) => {
      setParticipants(entries.map(([socketId, p]) => ({ socketId, ...p })));
    });

    socket.on("room:host", (hid: string) => {
      setHostId(hid);
    });

    socket.on("room:system", (text: string) => {
      setMessages((prev) => [...prev, { text, timestamp: Date.now(), system: true }]);
    });

    socket.on("room:kicked", () => {
      setKicked(true);
      socket.disconnect();
    });

    socket.on("chat:new", (msg: ChatMessage) => {
      setMessages((prev) => [...prev, msg]);
    });

    socket.on("clipboard:new", (entry: ClipboardShare) => {
      setClipboardFeed((prev) => [entry, ...prev]);
    });

    return () => {
      socket.emit("room:leave");
      socket.disconnect();
    };
  }, [roomId, name, isHost]);

  const sendMessage = useCallback((text: string) => {
    socketRef.current?.emit("chat:message", { roomId, name, text });
  }, [roomId, name]);

  const shareClipboard = useCallback((code: string, language?: string) => {
    socketRef.current?.emit("clipboard:share", { roomId, name, code, language });
  }, [roomId, name]);

  const addAiMessage = useCallback((text: string) => {
    setMessages((prev) => [...prev, { name: "PairSpace AI", text, timestamp: Date.now(), ai: true }]);
  }, []);

  const kickParticipant = useCallback((targetId: string) => {
    socketRef.current?.emit("admin:kick", { targetId });
  }, []);

  const transferHost = useCallback((targetId: string) => {
    socketRef.current?.emit("admin:transfer", { targetId });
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
