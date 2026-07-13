export const runtime = "edge";

declare class WebSocketPair {
  [index: number]: WebSocket;
  0: WebSocket;
  1: WebSocket;
}

interface Participant {
  ws: WebSocket;
  name: string;
  mic: boolean;
  camera: boolean;
  isHost: boolean;
}

interface Room {
  participants: Map<string, Participant>;
  hostId: string | null;
  timeoutId: ReturnType<typeof setTimeout> | null;
}

const rooms = new Map<string, Room>();
const GRACE_PERIOD_MS = 4 * 60 * 1000;

function getRoom(roomId: string): Room {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, { participants: new Map(), hostId: null, timeoutId: null });
  }
  return rooms.get(roomId)!;
}

function broadcast(roomId: string, message: unknown, excludeId?: string) {
  const room = rooms.get(roomId);
  if (!room) return;
  const data = JSON.stringify(message);
  room.participants.forEach((p, id) => {
    if (id !== excludeId) {
      try { p.ws.send(data); } catch { /* connection dropped */ }
    }
  });
}

function broadcastParticipants(roomId: string) {
  const room = rooms.get(roomId);
  if (!room) return;
  const list = Array.from(room.participants.entries()).map(([id, p]) => [
    id,
    { name: p.name, mic: p.mic, camera: p.camera, isHost: p.isHost },
  ]);
  broadcast(roomId, { type: "room:participants", participants: list });
}

function scheduleDestruction(roomId: string, room: Room) {
  room.timeoutId = setTimeout(() => {
    rooms.delete(roomId);
  }, GRACE_PERIOD_MS);
}

function leaveRoom(socketId: string, roomId: string) {
  if (!roomId) return;
  const room = rooms.get(roomId);
  if (!room) return;
  const entry = room.participants.get(socketId);
  room.participants.delete(socketId);

  if (room.hostId === socketId && room.participants.size > 0) {
    const nextHost = room.participants.entries().next().value;
    if (nextHost) {
      nextHost[1].isHost = true;
      room.hostId = nextHost[0];
      broadcast(roomId, { type: "room:host", hostId: nextHost[0] });
      broadcast(roomId, { type: "room:system", text: `${nextHost[1].name} is now the host.` });
    }
  } else if (room.participants.size === 0) {
    room.hostId = null;
    scheduleDestruction(roomId, room);
  }

  broadcastParticipants(roomId);
  if (entry) {
    broadcast(roomId, { type: "room:system", text: `${entry.name} left the room` });
  }
}

function handleMessage(ws: WebSocket, socketId: string, raw: string) {
  let msg: any;
  try { msg = JSON.parse(raw); } catch { return; }
  const { type } = msg;

  if (type === "room:join") {
    const { roomId, name, isHost } = msg;
    const room = getRoom(roomId);

    if (room.timeoutId) {
      clearTimeout(room.timeoutId);
      room.timeoutId = null;
    }

    const isHostJoined = isHost === true || room.participants.size === 0;
    room.participants.set(socketId, { ws, name, mic: true, camera: true, isHost: isHostJoined });
    if (isHostJoined) room.hostId = socketId;

    broadcastParticipants(roomId);
    ws.send(JSON.stringify({ type: "room:host", hostId: room.hostId }));
    broadcast(roomId, { type: "room:system", text: `${name} joined the room` }, socketId);
  }

  if (type === "room:leave") {
    // handled via close
  }

  if (type === "presence:update") {
    for (const [rid, room] of rooms) {
      const p = room.participants.get(socketId);
      if (p) {
        Object.assign(p, { mic: msg.mic, camera: msg.camera });
        broadcastParticipants(rid);
        break;
      }
    }
  }

  if (type === "admin:kick") {
    const { targetId } = msg;
    for (const [rid, room] of rooms) {
      const actor = room.participants.get(socketId);
      if (!actor || room.hostId !== socketId) continue;
      const target = room.participants.get(targetId);
      if (!target || target.isHost) continue;
      try { target.ws.send(JSON.stringify({ type: "room:kicked" })); } catch {}
      room.participants.delete(targetId);
      broadcastParticipants(rid);
      broadcast(rid, { type: "room:system", text: `${target.name} was removed by the host.` });
      if (room.participants.size === 0) {
        room.hostId = null;
        scheduleDestruction(rid, room);
      }
      break;
    }
  }

  if (type === "admin:transfer") {
    const { targetId } = msg;
    for (const [rid, room] of rooms) {
      if (room.hostId !== socketId) continue;
      const target = room.participants.get(targetId);
      if (!target) continue;
      const oldHost = room.participants.get(room.hostId);
      if (oldHost) oldHost.isHost = false;
      target.isHost = true;
      room.hostId = targetId;
      broadcastParticipants(rid);
      broadcast(rid, { type: "room:host", hostId: targetId });
      broadcast(rid, { type: "room:system", text: `${target.name} is now the host.` });
      break;
    }
  }

  if (type === "clipboard:share") {
    const { roomId, name, code, language } = msg;
    broadcast(roomId, { type: "clipboard:new", name, code, language, timestamp: Date.now() }, socketId);
  }

  if (type === "chat:message") {
    const { roomId, name, text } = msg;
    broadcast(roomId, { type: "chat:new", name, text, timestamp: Date.now() }, socketId);
  }

  if (type === "cursor:move") {
    const { roomId, name, line, file } = msg;
    broadcast(roomId, { type: "cursor:update", name, line, file }, socketId);
  }

  if (type === "webrtc:signal") {
    const { roomId, targetId, signal } = msg;
    const room = rooms.get(roomId);
    if (!room) return;
    const target = room.participants.get(targetId);
    if (target) {
      try { target.ws.send(JSON.stringify({ type: "webrtc:signal", from: socketId, signal })); } catch {}
    }
  }
}

export async function GET(request: Request) {
  const headers = Object.fromEntries(request.headers.entries());

  // If this is a WebSocket upgrade, Vercel handles it at the infrastructure
  // level and passes the WebSocket to the function. Try WebSocketPair first.
  try {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const socketId = crypto.randomUUID();

    server.accept();

    server.addEventListener("message", (event: MessageEvent) => {
      handleMessage(server, socketId, event.data as string);
    });

    server.addEventListener("close", () => {
      for (const [rid, room] of rooms) {
        if (room.participants.has(socketId)) {
          leaveRoom(socketId, rid);
          break;
        }
      }
    });

    return new Response(null, { status: 101, webSocket: client as any } as any);
  } catch {
    // WebSocketPair not available — fall back to SSE for Vercel Hobby
    const roomId = new URL(request.url).searchParams.get("roomId") || "unknown";

    const stream = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();
        controller.enqueue(encoder.encode(`event: connected\ndata: ${JSON.stringify({ roomId, headers })}\n\n`));
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  }
}
