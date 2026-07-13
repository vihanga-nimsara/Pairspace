export const runtime = "edge";

// --- Per-isolate state (shared across requests on the same Edge instance) ---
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

// @ts-ignore - globalThis is shared across requests within the same Edge isolate
const store: Map<string, Room> = (globalThis as any).__roomStore || new Map();
// @ts-ignore
if (!(globalThis as any).__roomStore) (globalThis as any).__roomStore = store;

const instanceId = crypto.randomUUID().slice(0, 8);

function getRoom(roomId: string): Room {
  if (!store.has(roomId)) {
    store.set(roomId, { participants: new Map(), hostId: null, sseClients: [] });
  }
  return store.get(roomId)!;
}

function sseSend(client: SseClient, data: unknown) {
  try {
    client.controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(data)}\n\n`));
  } catch {}
}

function broadcastSSE(roomId: string, data: unknown, excludeClientId?: string) {
  const room = store.get(roomId);
  if (!room) return;
  room.sseClients.forEach((c) => {
    if (c.clientId !== excludeClientId) sseSend(c, data);
  });
}

function broadcastParticipants(roomId: string) {
  const room = store.get(roomId);
  if (!room) return;
  const list = Array.from(room.participants.entries()).map(([id, p]) => [
    id,
    { name: p.name, mic: p.mic, camera: p.camera, isHost: p.isHost },
  ]);
  broadcastSSE(roomId, { type: "room:participants", participants: list });
}

function leaveRoom(clientId: string, roomId: string) {
  const room = store.get(roomId);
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
  }

  broadcastParticipants(roomId);
  broadcastSSE(roomId, { type: "room:system", text: `${entry.name} left the room` });
}

function handleMessage(clientId: string | null, msg: any, source: string) {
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

  if (type === "chat:message") {
    const { roomId, name, text } = msg;
    broadcastSSE(roomId, { type: "chat:new", name, text, timestamp: Date.now() });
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

      sseSend(client, { type: "room:participants", participants: [] });
      sseSend(client, { type: "debug", instanceId, roomId, clientId });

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

// --- POST: Client sends a message -------------------------------------
export async function POST(request: Request) {
  const msg = await request.json();
  const clientId = (msg as any).clientId || null;

  // Debug: check if SSE clients exist in this isolate
  const roomId = (msg as any).roomId || "";
  const room = store.get(roomId);
  const sseCount = room?.sseClients?.length || 0;

  handleMessage(clientId, msg, instanceId);

  return new Response(JSON.stringify({
    ok: true,
    instanceId,
    sseClientsInThisIsolate: sseCount,
  }), {
    headers: { "Content-Type": "application/json" },
  });
}
