export const runtime = "edge";

// --- In-memory room state (per Edge instance — works for hobby-scale) ---
interface Participant {
  name: string;
  mic: boolean;
  camera: boolean;
  isHost: boolean;
}

interface SseClient {
  controller: ReadableStreamDefaultController;
  clientId: string;
}

interface Room {
  participants: Map<string, Participant>;
  hostId: string | null;
  sseClients: SseClient[];
}

const rooms = new Map<string, Room>();
const GRACE_PERIOD_MS = 4 * 60 * 1000;

function getRoom(roomId: string): Room {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, { participants: new Map(), hostId: null, sseClients: [] });
  }
  return rooms.get(roomId)!;
}

function sseSend(client: SseClient, data: unknown) {
  try {
    client.controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(data)}\n\n`));
  } catch { /* closed */ }
}

function broadcastSSE(roomId: string, data: unknown, excludeClientId?: string) {
  const room = rooms.get(roomId);
  if (!room) return;
  room.sseClients.forEach((c) => {
    if (c.clientId !== excludeClientId) sseSend(c, data);
  });
}

function broadcastParticipants(roomId: string) {
  const room = rooms.get(roomId);
  if (!room) return;
  const list = Array.from(room.participants.entries()).map(([id, p]) => [
    id,
    { name: p.name, mic: p.mic, camera: p.camera, isHost: p.isHost },
  ]);
  broadcastSSE(roomId, { type: "room:participants", participants: list });
}

function scheduleDestruction(roomId: string, room: Room) {
  setTimeout(() => { rooms.delete(roomId); }, GRACE_PERIOD_MS);
}

function leaveRoom(clientId: string, roomId: string) {
  if (!roomId) return;
  const room = rooms.get(roomId);
  if (!room) return;
  const entry = room.participants.get(clientId);
  if (!entry) return;
  room.participants.delete(clientId);

  if (room.hostId === clientId && room.participants.size > 0) {
    const nextHost = room.participants.entries().next().value;
    if (nextHost) {
      nextHost[1].isHost = true;
      room.hostId = nextHost[0];
      broadcastSSE(roomId, { type: "room:host", hostId: nextHost[0] });
      broadcastSSE(roomId, { type: "room:system", text: `${nextHost[1].name} is now the host.` });
    }
  } else if (room.participants.size === 0) {
    room.hostId = null;
    scheduleDestruction(roomId, room);
  }

  broadcastParticipants(roomId);
  broadcastSSE(roomId, { type: "room:system", text: `${entry.name} left the room` });
}

function handleMessage(clientId: string | null, msg: any) {
  const { type } = msg;

  if (type === "room:join") {
    const { roomId, name, isHost } = msg;
    const room = getRoom(roomId);
    const cid = clientId || name + Date.now();
    const isHostJoined = isHost === true || room.participants.size === 0;
    room.participants.set(cid, { name, mic: true, camera: true, isHost: isHostJoined });
    if (isHostJoined) room.hostId = cid;
    broadcastParticipants(roomId);
    broadcastSSE(roomId, { type: "room:host", hostId: room.hostId });
    broadcastSSE(roomId, { type: "room:system", text: `${name} joined the room` });
  }

  if (type === "presence:update") {
    for (const [rid, room] of rooms) {
      const p = room.participants.get(clientId || "");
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
      if (room.hostId !== clientId) continue;
      const target = room.participants.get(targetId);
      if (!target || target.isHost) continue;
      room.participants.delete(targetId);
      broadcastParticipants(rid);
      broadcastSSE(rid, { type: "room:system", text: `${target.name} was removed by the host.` });
      if (room.participants.size === 0) { room.hostId = null; scheduleDestruction(rid, room); }
      break;
    }
  }

  if (type === "admin:transfer") {
    const { targetId } = msg;
    for (const [rid, room] of rooms) {
      if (room.hostId !== clientId) continue;
      const target = room.participants.get(targetId);
      if (!target) continue;
      const oldHost = room.hostId ? room.participants.get(room.hostId) : undefined;
      if (oldHost) oldHost.isHost = false;
      target.isHost = true;
      room.hostId = targetId;
      broadcastParticipants(rid);
      broadcastSSE(rid, { type: "room:host", hostId: targetId });
      broadcastSSE(rid, { type: "room:system", text: `${target.name} is now the host.` });
      break;
    }
  }

  if (type === "clipboard:share") {
    const { roomId, name, code, language } = msg;
    broadcastSSE(roomId, { type: "clipboard:new", name, code, language, timestamp: Date.now() });
  }

  if (type === "chat:message") {
    const { roomId, name, text } = msg;
    broadcastSSE(roomId, { type: "chat:new", name, text, timestamp: Date.now() });
  }

  if (type === "cursor:move") {
    const { roomId, name, line, file } = msg;
    broadcastSSE(roomId, { type: "cursor:update", name, line, file });
  }

  if (type === "room:leave" && clientId) {
    for (const [rid, room] of rooms) {
      if (room.participants.has(clientId)) {
        leaveRoom(clientId, rid);
        break;
      }
    }
  }
}

// --- GET: SSE stream for receiving events ------------------------------
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const roomId = searchParams.get("roomId") || "unknown";
  const clientId = searchParams.get("clientId") || crypto.randomUUID();

  const room = getRoom(roomId);

  const stream = new ReadableStream({
    start(controller) {
      const client: SseClient = { controller, clientId };
      room.sseClients.push(client);

      // Send current participant list immediately
      const list = Array.from(room.participants.entries()).map(([id, p]) => [
        id,
        { name: p.name, mic: p.mic, camera: p.camera, isHost: p.isHost },
      ]);
      sseSend(client, { type: "room:participants", participants: list });

      const keepAlive = setInterval(() => {
        sseSend(client, { type: "ping" });
      }, 15000);

      request.signal.addEventListener("abort", () => {
        room.sseClients = room.sseClients.filter((c) => c.controller !== controller);
        leaveRoom(clientId, roomId);
        clearInterval(keepAlive);
      });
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

// --- POST: Client sends a message (relayed to all SSE streams) ---------
export async function POST(request: Request) {
  const msg = await request.json();
  const clientId = (msg as any).clientId || null;
  handleMessage(clientId, msg);
  return new Response("ok");
}
