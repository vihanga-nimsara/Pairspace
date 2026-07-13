export const runtime = "edge";

// ---------------------------------------------------------------------------
// Redis via REST API for cross-instance message sharing.
// Falls back to local in-memory if unavailable.
// ---------------------------------------------------------------------------
const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const hasRedis = !!(REDIS_URL && REDIS_TOKEN);

async function redisCmd(...args: string[]): Promise<any> {
  if (!hasRedis) return null;
  try {
    const res = await fetch(REDIS_URL!, {
      method: "POST",
      headers: { Authorization: `Bearer ${REDIS_TOKEN!}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    const json = await res.json();
    return json.result;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// In-memory room state (participants, host, kicked stay per-instance).
// ---------------------------------------------------------------------------
const memStore = new Map<string, any>();

function room(roomId: string) {
  if (!memStore.has(roomId)) {
    memStore.set(roomId, {
      participants: new Map<string, any>(),
      hostId: null as string | null,
      messages: [] as any[],
      msgCounter: 0,
    });
  }
  return memStore.get(roomId);
}

// --- Participants -----------------------------------------------------------
function addParticipant(roomId: string, clientId: string, data: any) {
  data.lastSeen = Date.now();
  room(roomId).participants.set(clientId, data);
}

function removeParticipant(roomId: string, clientId: string) {
  room(roomId).participants.delete(clientId);
}

function getParticipants(roomId: string): [string, any][] {
  const r = room(roomId);
  const now = Date.now();
  const out: [string, any][] = [];
  for (const [id, data] of r.participants) {
    if (now - data.lastSeen < 60000) {
      out.push([id, data]);
    } else {
      r.participants.delete(id);
    }
  }
  return out;
}

function refreshPresence(roomId: string, clientId: string) {
  const p = room(roomId).participants.get(clientId);
  if (p) p.lastSeen = Date.now();
}

function getParticipant(roomId: string, clientId: string): any | null {
  return room(roomId).participants.get(clientId) ?? null;
}

function getParticipantCount(roomId: string): number {
  return getParticipants(roomId).length;
}

// --- Host -------------------------------------------------------------------
function setHost(roomId: string, hostId: string | null) {
  room(roomId).hostId = hostId;
}

function getHost(roomId: string): string | null {
  return room(roomId).hostId;
}

// --- Kicked -----------------------------------------------------------------
const memKicked = new Set<string>();
function setKicked(roomId: string, targetId: string) {
  memKicked.add(`${roomId}:${targetId}`);
}
function isKicked(roomId: string, targetId: string): boolean {
  return memKicked.has(`${roomId}:${targetId}`);
}

// --- Messages ---------------------------------------------------------------
async function addMessage(roomId: string, msg: any) {
  let id: number;
  if (hasRedis) {
    const res = await redisCmd("INCR", `counter:${roomId}`);
    if (res !== null) {
      id = res;
    } else {
      const r = room(roomId);
      r.msgCounter++;
      id = r.msgCounter;
    }
  } else {
    const r = room(roomId);
    r.msgCounter++;
    id = r.msgCounter;
  }
  msg.id = id;
  msg._ts = Date.now();
  const r = room(roomId);
  r.messages.unshift(msg);
  if (r.messages.length > 200) r.messages.length = 200;
  if (hasRedis) {
    await redisCmd("LPUSH", `msgs:${roomId}`, JSON.stringify(msg));
  }
}

async function getNewMessages(roomId: string, sinceId = 0): Promise<any[]> {
  const r = room(roomId);
  const local = r.messages.filter((m: any) => m.id > sinceId).reverse();
  if (!hasRedis) return local;
  try {
    const raw: string[] = await redisCmd("LRANGE", `msgs:${roomId}`, "0", "-1") || [];
    const fromRedis: any[] = [];
    for (const s of raw) {
      try {
        const m = JSON.parse(s as string);
        if (m.id > sinceId) fromRedis.push(m);
      } catch {}
    }
    const seen = new Set(local.map((m: any) => m.id));
    const merged = [...local];
    for (const m of fromRedis) {
      if (!seen.has(m.id)) {
        merged.push(m);
        seen.add(m.id);
        if (!r.messages.find((lm: any) => lm.id === m.id)) {
          r.messages.unshift(m);
          if (r.messages.length > 200) r.messages.length = 200;
        }
      }
    }
    merged.sort((a: any, b: any) => a.id - b.id);
    return merged;
  } catch {
    return local;
  }
}

// --- Message handler --------------------------------------------------------
async function handleMessage(clientId: string | null, msg: any) {
  const { type } = msg;
  if (type === "room:join") {
    const { roomId, name, isHost } = msg;
    const cid = clientId || name + Date.now();
    memKicked.delete(`${roomId}:${cid}`);
    for (const [eid, edata] of getParticipants(roomId)) {
      if (edata.name === name && eid !== cid) removeParticipant(roomId, eid);
    }
    const count = getParticipantCount(roomId);
    const isHostJoined = isHost || count === 0;
    addParticipant(roomId, cid, { name, mic: true, camera: true, isHost: isHostJoined });
    if (isHostJoined) setHost(roomId, cid);
    await addMessage(roomId, { type: "room:system", text: `${name} joined the room` });
  }
  if (type === "chat:message") {
    await addMessage(msg.roomId, { type: "chat:new", name: msg.name, text: msg.text, timestamp: Date.now() });
  }
  if (type === "clipboard:share") {
    await addMessage(msg.roomId, { type: "clipboard:new", name: msg.name, code: msg.code, language: msg.language, timestamp: Date.now() });
  }
  if (type === "admin:kick") {
    const d = getParticipant(msg.roomId, msg.targetId);
    removeParticipant(msg.roomId, msg.targetId);
    setKicked(msg.roomId, msg.targetId);
    if (d) await addMessage(msg.roomId, { type: "room:system", text: `${d.name} was removed from the room` });
  }
  if (type === "room:leave") {
    const d = getParticipant(msg.roomId, msg.clientId);
    removeParticipant(msg.roomId, msg.clientId);
    const c = getParticipantCount(msg.roomId);
    if (c === 0) setHost(msg.roomId, null);
    if (d) await addMessage(msg.roomId, { type: "room:system", text: `${d.name} left the room` });
  }
  if (type === "admin:transfer") {
    setHost(msg.roomId, msg.targetId);
    for (const [id, data] of getParticipants(msg.roomId)) {
      addParticipant(msg.roomId, id, { ...data, isHost: id === msg.targetId });
    }
    await addMessage(msg.roomId, { type: "room:host", hostId: msg.targetId });
  }
  if (typeof type === "string" && type.startsWith("signal:")) {
    await addMessage(msg.roomId, { type, from: msg.from || clientId, data: msg.data, timestamp: Date.now() });
  }
  if (type === "room:share") {
    await addMessage(msg.roomId, { type: "room:system", text: `${msg.name} started sharing their screen` });
  }
  if (type === "room:unshare") {
    await addMessage(msg.roomId, { type: "room:system", text: `${msg.name} stopped sharing their screen` });
  }
  if (type === "room:end") {
    await addMessage(msg.roomId, { type: "room:ended" });
    const participants = getParticipants(msg.roomId);
    for (const [cid] of participants) {
      setKicked(msg.roomId, cid);
    }
    memStore.delete(msg.roomId);
  }
}

function sseSend(controller: ReadableStreamDefaultController, data: unknown) {
  try { controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(data)}\n\n`)); } catch {}
}

// --- GET: SSE stream --------------------------------------------------------
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const roomId = searchParams.get("roomId") || "unknown";
  const clientId = searchParams.get("clientId") || crypto.randomUUID();
  const name = searchParams.get("name");
  const isHost = searchParams.get("isHost") === "true";

  if (name) await handleMessage(clientId, { type: "room:join", roomId, name, isHost });

  let lastMsgId = 0;

  const stream = new ReadableStream({
    start(controller) {
      let list = getParticipants(roomId);
      sseSend(controller, { type: "room:participants", participants: list });
      sseSend(controller, { type: "room:system", text: `debug: hasRedis=${hasRedis}` });
      (async () => {
        const testWrite = await redisCmd("SET", "debug:ping", "pong");
        const testRead = await redisCmd("GET", "debug:ping");
        sseSend(controller, { type: "room:system", text: `debug: redisWrite=${JSON.stringify(testWrite)} redisRead=${JSON.stringify(testRead)}` });
        sseSend(controller, { type: "room:system", text: `debug: roomId="${roomId}" clientId="${clientId}"` });
      })();
      const hid = getHost(roomId);
      if (hid) sseSend(controller, { type: "room:host", hostId: hid });

      const poller = setInterval(async () => {
        try {
          refreshPresence(roomId, clientId);
          const newMsgs = await getNewMessages(roomId, lastMsgId);
          for (const m of newMsgs) {
            if (m.id > lastMsgId) lastMsgId = m.id;
            if (["room:system", "chat:new", "clipboard:new", "room:host", "room:ended"].includes(m.type) || m.type.startsWith("signal:")) sseSend(controller, m);
          }
          list = getParticipants(roomId);
          sseSend(controller, { type: "room:participants", participants: list });
          if (isKicked(roomId, clientId)) sseSend(controller, { type: "room:kicked" });
        } catch {}
      }, 1500);

      const keepAlive = setInterval(() => sseSend(controller, { type: "ping" }), 15000);

      request.signal.addEventListener("abort", () => {
        clearInterval(poller);
        clearInterval(keepAlive);
        removeParticipant(roomId, clientId);
      });
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" },
  });
}

// --- POST: receive messages from client -------------------------------------
export async function POST(request: Request) {
  const msg = await request.json();
  await handleMessage((msg as any).clientId || null, msg);
  return new Response("ok");
}
