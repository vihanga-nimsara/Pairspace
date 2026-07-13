// Local development server: Next.js + WebSocket (/api/ws) on one HTTP server.
// On Vercel, /api/ws is handled by the Edge Function at src/app/api/ws/route.ts.
// This file exists only for local dev — the /api/ws handler mirrors the Edge implementation.

const { createServer } = require("http");
const next = require("next");
const { WebSocketServer } = require("ws");

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();

// --- In-memory room state (same protocol as the Edge route) ----------
const rooms = new Map();
const GRACE_PERIOD_MS = 4 * 60 * 1000;

function getRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, { participants: new Map(), hostId: null, timeoutId: null });
  }
  return rooms.get(roomId);
}

function broadcast(roomId, message, excludeId) {
  const room = rooms.get(roomId);
  if (!room) return;
  const data = JSON.stringify(message);
  room.participants.forEach((p, id) => {
    if (id !== excludeId) {
      try { p.ws.send(data); } catch {}
    }
  });
}

function broadcastParticipants(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  const list = Array.from(room.participants.entries()).map(([id, p]) => [
    id,
    { name: p.name, mic: p.mic, camera: p.camera, isHost: p.isHost },
  ]);
  broadcast(roomId, { type: "room:participants", participants: list });
}

function scheduleDestruction(roomId, room) {
  room.timeoutId = setTimeout(() => { rooms.delete(roomId); }, GRACE_PERIOD_MS);
}

function leaveRoom(socketId, roomId) {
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
  if (entry) broadcast(roomId, { type: "room:system", text: `${entry.name} left the room` });
}

function handleMessage(ws, socketId, raw) {
  let msg;
  try { msg = JSON.parse(raw); } catch { return; }
  const { type } = msg;

  if (type === "room:join") {
    const { roomId, name, isHost } = msg;
    const room = getRoom(roomId);
    if (room.timeoutId) { clearTimeout(room.timeoutId); room.timeoutId = null; }

    const isHostJoined = isHost === true || room.participants.size === 0;
    room.participants.set(socketId, { ws, name, mic: true, camera: true, isHost: isHostJoined });
    if (isHostJoined) room.hostId = socketId;

    broadcastParticipants(roomId);
    ws.send(JSON.stringify({ type: "room:host", hostId: room.hostId }));
    broadcast(roomId, { type: "room:system", text: `${name} joined the room` }, socketId);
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
      if (room.participants.size === 0) { room.hostId = null; scheduleDestruction(rid, room); }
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

  if (type === "room:end") {
    const { roomId } = msg;
    broadcast(roomId, { type: "room:ended" });
    const room = rooms.get(roomId);
    if (room) {
      room.participants.forEach((p, id) => {
        try { p.ws.send(JSON.stringify({ type: "room:kicked" })); } catch {}
      });
      clearTimeout(room.timeoutId);
      rooms.delete(roomId);
    }
  }

  if (type === "clipboard:share") {
    const { roomId, name, code, language } = msg;
    broadcast(roomId, { type: "clipboard:new", name, code, language, timestamp: Date.now() }, socketId);
  }

  if (type === "chat:message") {
    const { roomId, name, text } = msg;
    broadcast(roomId, { type: "chat:new", name, text, timestamp: Date.now() });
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

// --- Bootstrap --------------------------------------------------------
app.prepare().then(() => {
  const httpServer = createServer((req, res) => handle(req, res));

  // WebSocket server on /api/ws
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/api/ws") {
      wss.handleUpgrade(req, socket, head, (ws) => {
        const socketId = crypto.randomUUID();

        ws.on("message", (data) => handleMessage(ws, socketId, data.toString()));

        ws.on("close", () => {
          for (const [rid, room] of rooms) {
            if (room.participants.has(socketId)) {
              leaveRoom(socketId, rid);
              break;
            }
          }
        });
      });
    } else {
      socket.destroy();
    }
  });

  const PORT = process.env.PORT || 3000;
  httpServer.listen(PORT, () => {
    console.log(`> PairSpace ready on http://localhost:${PORT}`);
  }).on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.log(`> Port ${PORT} occupied. Retrying on port ${PORT + 1}...`);
      httpServer.listen(PORT + 1);
    } else {
      console.error(err);
    }
  });
});
