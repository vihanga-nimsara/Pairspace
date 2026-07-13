export const runtime = "edge";

// ---------------------------------------------------------------------------
// Shared state via Upstash Redis REST API (cross-instance) — raw fetch to
// avoid Node.js SDK incompatibility with Edge Runtime.
// Falls back to in-memory Map if env vars aren't set (local dev).
// ---------------------------------------------------------------------------

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

async function redisCmd(command: string, ...args: string[]): Promise<any> {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) return null;
  const resp = await fetch(UPSTASH_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${UPSTASH_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([command, ...args]),
  });
  if (!resp.ok) return null;
  const body = await resp.json();
  return body.result;
}

const ROOM_PARTICIPANTS = (roomId: string) => `room:${roomId}:participants`;
const ROOM_HOST = (roomId: string) => `room:${roomId}:host`;
const ROOM_MESSAGES = (roomId: string) => `room:${roomId}:messages`;
const ROOM_MSG_COUNTER = (roomId: string) => `room:${roomId}:msgCounter`;
const KICKED_KEY = (roomId: string, clientId: string) => `room:${roomId}:kicked:${clientId}`;

const hasRedis = () => !!(UPSTASH_URL && UPSTASH_TOKEN);

// --- In-memory fallback (same-instance only) --------------------------------
const memStore = new Map<string, any>();

function memRoom(roomId: string) {
  if (!memStore.has(roomId)) {
    memStore.set(roomId, { participants: new Map(), hostId: null, messages: [], msgCounter: 0 });
  }
  return memStore.get(roomId);
}

// --- Participants -----------------------------------------------------------
async function addParticipant(roomId: string, clientId: string, data: any) {
  if (hasRedis()) {
    await redisCmd("HSET", ROOM_PARTICIPANTS(roomId), clientId, JSON.stringify(data));
  } else {
    memRoom(roomId).participants.set(clientId, data);
  }
}

async function removeParticipant(roomId: string, clientId: string) {
  if (hasRedis()) {
    await redisCmd("HDEL", ROOM_PARTICIPANTS(roomId), clientId);
  } else {
    memRoom(roomId).participants.delete(clientId);
  }
}

async function getParticipants(roomId: string): Promise<[string, any][]> {
  if (hasRedis()) {
    const raw = await redisCmd("HGETALL", ROOM_PARTICIPANTS(roomId));
    if (!raw || typeof raw !== "object") return [];
    const entries: [string, any][] = [];
    for (const key of Object.keys(raw)) {
      try { entries.push([key, JSON.parse(raw[key])]); } catch {}
    }
    return entries;
  }
  return Array.from(memRoom(roomId).participants.entries());
}

async function getParticipantCount(roomId: string): Promise<number> {
  if (hasRedis()) {
    const count = await redisCmd("HLEN", ROOM_PARTICIPANTS(roomId));
    return typeof count === "number" ? count : 0;
  }
  return memRoom(roomId).participants.size;
}

async function getParticipant(roomId: string, clientId: string): Promise<any | null> {
  if (hasRedis()) {
    const raw = await redisCmd("HGET", ROOM_PARTICIPANTS(roomId), clientId);
    if (!raw || typeof raw !== "string") return null;
    try { return JSON.parse(raw); } catch { return null; }
  }
  return memRoom(roomId).participants.get(clientId) ?? null;
}

// --- Host -------------------------------------------------------------------
async function setHost(roomId: string, hostId: string | null) {
  if (hasRedis()) {
    if (hostId) await redisCmd("SET", ROOM_HOST(roomId), hostId);
    else await redisCmd("DEL", ROOM_HOST(roomId));
  } else {
    memRoom(roomId).hostId = hostId;
  }
}

async function getHost(roomId: string): Promise<string | null> {
  if (hasRedis()) {
    const raw = await redisCmd("GET", ROOM_HOST(roomId));
    return typeof raw === "string" ? raw : null;
  }
  return memRoom(roomId).hostId;
}

// --- Kicked set -------------------------------------------------------------
const memKicked = new Set<string>();

async function setKicked(roomId: string, targetId: string) {
  if (hasRedis()) {
    await redisCmd("SETEX", KICKED_KEY(roomId, targetId), "60", "1");
  } else {
    memKicked.add(`${roomId}:${targetId}`);
  }
}

async function isKicked(roomId: string, targetId: string): Promise<boolean> {
  if (hasRedis()) {
    return !!(await redisCmd("GET", KICKED_KEY(roomId, targetId)));
  }
  return memKicked.has(`${roomId}:${targetId}`);
}

// --- Messages ---------------------------------------------------------------
async function addMessage(roomId: string, msg: any) {
  if (hasRedis()) {
    const id = await redisCmd("INCR", ROOM_MSG_COUNTER(roomId));
    msg.id = typeof id === "number" ? id : Date.now();
    await redisCmd("LPUSH", ROOM_MESSAGES(roomId), JSON.stringify(msg));
    await redisCmd("LTRIM", ROOM_MESSAGES(roomId), "0", "199");
  } else {
    const room = memRoom(roomId);
    room.msgCounter++;
    msg.id = room.msgCounter;
    room.messages.unshift(msg);
    if (room.messages.length > 200) room.messages.length = 200;
  }
}

async function getNewMessages(roomId: string, sinceId = 0): Promise<any[]> {
  if (hasRedis()) {
    const raw = await redisCmd("LRANGE", ROOM_MESSAGES(roomId), "0", "-1");
    if (!Array.isArray(raw) || raw.length === 0) return [];
    return raw
      .map((m: string) => { try { return JSON.parse(m); } catch { return null; } })
      .filter((m: any) => m && m.id > sinceId)
      .reverse();
  }
  const room = memRoom(roomId);
  return room.messages.filter((m: any) => m.id > sinceId).reverse();
}

// --- Message handler --------------------------------------------------------
async function handleMessage(clientId: string | null, msg: any) {
  const { type } = msg;

  if (type === "room:join") {
    const { roomId, name, isHost } = msg;
    const cid = clientId || name + Date.now();
    // Remove stale participants with the same name
    const existing = await getParticipants(roomId);
    for (const [eid, edata] of existing) {
      if (edata.name === name && eid !== cid) {
        await removeParticipant(roomId, eid);
      }
    }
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
    const kickedData = await getParticipant(roomId, targetId);
    await removeParticipant(roomId, targetId);
    if (kickedData) {
      await addMessage(roomId, { type: "room:system", text: `${kickedData.name} was removed from the room` });
    }
  }

  if (type === "room:leave") {
    const { roomId, clientId } = msg;
    if (clientId) {
      const data = await getParticipant(roomId, clientId);
      await removeParticipant(roomId, clientId);
      const count = await getParticipantCount(roomId);
      if (count === 0) await setHost(roomId, null);
      if (data) {
        await addMessage(roomId, { type: "room:system", text: `${data.name} left the room` });
      }
    }
  }

  if (type === "admin:transfer") {
    const { roomId, targetId } = msg;
    await setHost(roomId, targetId);
    const participants = await getParticipants(roomId);
    for (const [id, data] of participants) {
      await addParticipant(roomId, id, { ...data, isHost: id === targetId });
    }
    await addMessage(roomId, { type: "room:host", hostId: targetId });
  }
}

// --- SSE helpers ------------------------------------------------------------
function sseSend(controller: ReadableStreamDefaultController, data: unknown) {
  try {
    controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(data)}\n\n`));
  } catch {}
}

// --- GET: SSE stream --------------------------------------------------------
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const roomId = searchParams.get("roomId") || "unknown";
  const clientId = searchParams.get("clientId") || crypto.randomUUID();
  const name = searchParams.get("name");
  const isHost = searchParams.get("isHost") === "true";

  if (name) {
    await handleMessage(clientId, { type: "room:join", roomId, name, isHost });
  }

  let lastMsgId = 0;

  const stream = new ReadableStream({
    async start(controller) {
      const list = await getParticipants(roomId);
      sseSend(controller, { type: "room:participants", participants: list });

      const hostId = await getHost(roomId);
      if (hostId) sseSend(controller, { type: "room:host", hostId });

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

          const list = await getParticipants(roomId);
          sseSend(controller, { type: "room:participants", participants: list });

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

// --- POST: receive messages from client -------------------------------------
export async function POST(request: Request) {
  const msg = await request.json();
  const clientId = (msg as any).clientId || null;
  await handleMessage(clientId, msg);
  return new Response("ok");
}
