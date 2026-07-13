import { Redis } from "@upstash/redis";

export const runtime = "edge";

// --- Shared state via Upstash Redis (cross-instance) --------------------
// Falls back to in-memory Map if env vars aren't set (local dev).

let redis: any = null;
if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
  redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  });
}

const ROOM_PARTICIPANTS = (roomId: string) => `room:${roomId}:participants`;
const ROOM_HOST = (roomId: string) => `room:${roomId}:host`;
const ROOM_MESSAGES = (roomId: string) => `room:${roomId}:messages`;
const ROOM_MSG_COUNTER = (roomId: string) => `room:${roomId}:msgCounter`;

// In-memory fallback (same-instance only)
const memStore = new Map<string, any>();

function memRoom(roomId: string) {
  if (!memStore.has(roomId)) {
    memStore.set(roomId, { participants: new Map(), hostId: null, messages: [], msgCounter: 0 });
  }
  return memStore.get(roomId);
}

// --- Participants -------------------------------------------------------
async function addParticipant(roomId: string, clientId: string, data: any) {
  if (redis) {
    await redis.hset(ROOM_PARTICIPANTS(roomId), { [clientId]: JSON.stringify(data) });
  } else {
    memRoom(roomId).participants.set(clientId, data);
  }
}

async function removeParticipant(roomId: string, clientId: string) {
  if (redis) {
    await redis.hdel(ROOM_PARTICIPANTS(roomId), clientId);
  } else {
    memRoom(roomId).participants.delete(clientId);
  }
}

async function getParticipants(roomId: string): Promise<[string, any][]> {
  if (redis) {
    const raw: Record<string, string> | null = await redis.hgetall(ROOM_PARTICIPANTS(roomId));
    if (!raw) return [];
    return Object.entries(raw).map(([id, val]) => [id, JSON.parse(val)]);
  }
  return Array.from(memRoom(roomId).participants.entries());
}

async function getParticipantCount(roomId: string): Promise<number> {
  if (redis) {
    return await redis.hlen(ROOM_PARTICIPANTS(roomId));
  }
  return memRoom(roomId).participants.size;
}

async function getParticipant(roomId: string, clientId: string): Promise<any | null> {
  if (redis) {
    const raw = await redis.hget(ROOM_PARTICIPANTS(roomId), clientId);
    return raw ? JSON.parse(raw as string) : null;
  }
  return memRoom(roomId).participants.get(clientId) ?? null;
}

// --- Host ---------------------------------------------------------------
async function setHost(roomId: string, hostId: string | null) {
  if (redis) {
    if (hostId) await redis.set(ROOM_HOST(roomId), hostId);
    else await redis.del(ROOM_HOST(roomId));
  } else {
    memRoom(roomId).hostId = hostId;
  }
}

async function getHost(roomId: string): Promise<string | null> {
  if (redis) {
    return await redis.get(ROOM_HOST(roomId));
  }
  return memRoom(roomId).hostId;
}

// --- Kicked set ---------------------------------------------------------
const KICKED = (roomId: string, clientId: string) => `room:${roomId}:kicked:${clientId}`;
const memKicked = new Set<string>();

async function setKicked(roomId: string, targetId: string) {
  if (redis) {
    await redis.set(KICKED(roomId, targetId), "1", { ex: 60 });
  } else {
    memKicked.add(`${roomId}:${targetId}`);
  }
}

async function isKicked(roomId: string, targetId: string): Promise<boolean> {
  if (redis) {
    return !!(await redis.get(KICKED(roomId, targetId)));
  }
  return memKicked.has(`${roomId}:${targetId}`);
}

// --- Messages -----------------------------------------------------------
async function addMessage(roomId: string, msg: any) {
  if (redis) {
    const id = await redis.incr(ROOM_MSG_COUNTER(roomId));
    msg.id = id;
    await redis.lpush(ROOM_MESSAGES(roomId), JSON.stringify(msg));
    await redis.ltrim(ROOM_MESSAGES(roomId), 0, 199);
  } else {
    const room = memRoom(roomId);
    room.msgCounter++;
    msg.id = room.msgCounter;
    room.messages.unshift(msg);
    if (room.messages.length > 200) room.messages.length = 200;
  }
}

async function getNewMessages(roomId: string, sinceId = 0): Promise<any[]> {
  if (redis) {
    const raw = await redis.lrange(ROOM_MESSAGES(roomId), 0, -1);
    if (!raw || raw.length === 0) return [];
    return raw
      .map((m: string) => JSON.parse(m))
      .filter((m: any) => m.id > sinceId)
      .reverse();
  }
  const room = memRoom(roomId);
  return room.messages.filter((m: any) => m.id > sinceId).reverse();
}

// --- SSE helpers --------------------------------------------------------
function sseSend(controller: ReadableStreamDefaultController, data: unknown) {
  try {
    controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(data)}\n\n`));
  } catch {}
}

// --- Message handler ----------------------------------------------------
async function handleMessage(clientId: string | null, msg: any) {
  const { type } = msg;

  if (type === "room:join") {
    const { roomId, name, isHost } = msg;
    const cid = clientId || name + Date.now();
    const count = await getParticipantCount(roomId);
    const isHostJoined = isHost || count === 0;
    await addParticipant(roomId, cid, { name, mic: true, camera: true, isHost: isHostJoined });
    if (isHostJoined) await setHost(roomId, cid);
    await addMessage(roomId, { type: "room:system", text: `${name} joined the room` });
  }

  if (type === "chat:message") {
    const { roomId, name, text } = msg;
    await addMessage(roomId, { type: "chat:new", name, text, timestamp: Date.now() });
  }

  if (type === "clipboard:share") {
    const { roomId, name, code, language } = msg;
    await addMessage(roomId, { type: "clipboard:new", name, code, language, timestamp: Date.now() });
  }

  if (type === "admin:kick") {
    const { roomId, targetId } = msg;
    await setKicked(roomId, targetId);
    // Remove the kicked participant
    const kickedData = await getParticipant(roomId, targetId);
    await removeParticipant(roomId, targetId);
    if (kickedData) {
      await addMessage(roomId, { type: "room:system", text: `${kickedData.name} was removed from the room` });
    }
  }

  if (type === "admin:transfer") {
    const { roomId, targetId } = msg;
    await setHost(roomId, targetId);
    // Update participants to reflect new host
    const participants = await getParticipants(roomId);
    for (const [id, data] of participants) {
      await addParticipant(roomId, id, { ...data, isHost: id === targetId });
    }
    await addMessage(roomId, { type: "room:host", hostId: targetId });
  }
}

// --- GET: SSE stream ----------------------------------------------------
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const roomId = searchParams.get("roomId") || "unknown";
  const clientId = searchParams.get("clientId") || crypto.randomUUID();
  const name = searchParams.get("name");
  const isHost = searchParams.get("isHost") === "true";

  // Process room:join immediately
  if (name) {
    await handleMessage(clientId, { type: "room:join", roomId, name, isHost });
  }

  let lastMsgId = 0;

  const stream = new ReadableStream({
    async start(controller) {
      // Push current participant list
      const list = await getParticipants(roomId);
      sseSend(controller, { type: "room:participants", participants: list });

      const hostId = await getHost(roomId);
      if (hostId) sseSend(controller, { type: "room:host", hostId });

      // Poll Redis every 1.5s for new messages
      const poller = setInterval(async () => {
        try {
          const newMsgs = await getNewMessages(roomId, lastMsgId);
          for (const m of newMsgs) {
            if (m.id > lastMsgId) lastMsgId = m.id;
            const fwd = ["room:system", "chat:new", "clipboard:new", "room:host"];
            if (fwd.includes(m.type)) {
              sseSend(controller, m);
            }
          }
          // Refresh participant list
          const list = await getParticipants(roomId);
          sseSend(controller, { type: "room:participants", participants: list });
          // Check if this client was kicked
          if (await isKicked(roomId, clientId)) {
            sseSend(controller, { type: "room:kicked" });
          }
        } catch {}
      }, 1500);

      const keepAlive = setInterval(() => {
        sseSend(controller, { type: "ping" });
      }, 15000);

      request.signal.addEventListener("abort", () => {
        clearInterval(poller);
        clearInterval(keepAlive);
        if (name) {
          removeParticipant(roomId, clientId).then(() => {
            getParticipantCount(roomId).then((count) => {
              if (count === 0) setHost(roomId, null);
            });
          });
        }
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

// --- POST: receive messages from client --------------------------------
export async function POST(request: Request) {
  const msg = await request.json();
  const clientId = (msg as any).clientId || null;
  await handleMessage(clientId, msg);
  return new Response("ok");
}
