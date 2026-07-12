"use client";

import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import type { ChatMessage, ClipboardShare, Participant } from "@/types";

export function useRoomSocket(roomId: string, name: string) {
  const socketRef = useRef<Socket | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [clipboardFeed, setClipboardFeed] = useState<ClipboardShare[]>([]);

  useEffect(() => {
    const socket = io({ path: "/socket.io" });
    socketRef.current = socket;

    socket.emit("room:join", { roomId, name });

    socket.on("room:participants", (entries: [string, Omit<Participant, "socketId">][]) => {
      setParticipants(entries.map(([socketId, p]) => ({ socketId, ...p })));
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
  }, [roomId, name]);

  function sendMessage(text: string) {
    socketRef.current?.emit("chat:message", { roomId, name, text });
  }

  function shareClipboard(code: string, language?: string) {
    socketRef.current?.emit("clipboard:share", { roomId, name, code, language });
  }

  return { participants, messages, clipboardFeed, sendMessage, shareClipboard };
}
