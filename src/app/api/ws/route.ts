export const runtime = "edge";

// ---------------------------------------------------------------------------
// Room state stored in-memory per Edge instance.
// Simple, reliable — no Redis dependency.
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
function addMessage(roomId: string, msg: any) {
  const r = room(roomId);
  r.msgCounter++;
  msg.id = r.msgCounter;
  r.messages.unshift(msg);
  if (r.messages.length > 200) r.messages.length = 200;
}

function getNewMessages(roomId: string, sinceId = 0): any[] {
  return room(roomId).messages.filter((m: any) => m.id > sinceId).reverse();
}

// --- Message handler --------------------------------------------------------
async function handleMessage(clientId: string | null, msg: any) {
  const { type } = msg;
  if (type === "room:join") {
    const { roomId, name, isHost } = msg;
    const cid = clientId || name + Date.now();
    for (const [eid, edata] of getParticipants(roomId)) {
      if (edata.name === name && eid !== cid) removeParticipant(roomId, eid);
    }
    const count = getParticipantCount(roomId);
    const isHostJoined = isHost || count === 0;
    addParticipant(roomId, cid, { name, mic: true, camera: true, isHost: isHostJoined });
    if (isHostJoined) setHost(roomId, cid);
    addMessage(roomId, { type: "room:system", text: `${name} joined the room` });
  }
  if (type === "chat:message") {
    addMessage(msg.roomId, { type: "chat:new", name: msg.name, text: msg.text, timestamp: Date.now() });
  }
  if (type === "clipboard:share") {
    addMessage(msg.roomId, { type: "clipboard:new", name: msg.name, code: msg.code, language: msg.language, timestamp: Date.now() });
  }
  if (type === "admin:kick") {
    const d = getParticipant(msg.roomId, msg.targetId);
    removeParticipant(msg.roomId, msg.targetId);
    setKicked(msg.roomId, msg.targetId);
    if (d) addMessage(msg.roomId, { type: "room:system", text: `${d.name} was removed from the room` });
  }
  if (type === "room:leave") {
    const d = getParticipant(msg.roomId, msg.clientId);
    removeParticipant(msg.roomId, msg.clientId);
    const c = getParticipantCount(msg.roomId);
    if (c === 0) setHost(msg.roomId, null);
    if (d) addMessage(msg.roomId, { type: "room:system", text: `${d.name} left the room` });
  }
  if (type === "admin:transfer") {
    setHost(msg.roomId, msg.targetId);
    for (const [id, data] of getParticipants(msg.roomId)) {
      addParticipant(msg.roomId, id, { ...data, isHost: id === msg.targetId });
    }
    addMessage(msg.roomId, { type: "room:host", hostId: msg.targetId });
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
      const hid = getHost(roomId);
      if (hid) sseSend(controller, { type: "room:host", hostId: hid });

      const poller = setInterval(() => {
        try {
          refreshPresence(roomId, clientId);
          const newMsgs = getNewMessages(roomId, lastMsgId);
          for (const m of newMsgs) {
            if (m.id > lastMsgId) lastMsgId = m.id;
            if (["room:system", "chat:new", "clipboard:new", "room:host"].includes(m.type)) sseSend(controller, m);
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
