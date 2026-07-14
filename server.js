// Local development server: Next.js + WebSocket (/api/ws) on one HTTP server.
// On Vercel, /api/ws is handled by the Edge Function at src/app/api/ws/route.ts.
// This file exists only for local dev — the /api/ws handler mirrors the Edge implementation.

const { createServer } = require("http");
const next = require("next");
const { WebSocketServer } = require("ws");

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();

// --- In-memory room state (shared by SSE & WebSocket) -------------------
const rooms = new Map();
const GRACE_PERIOD_MS = 4 * 60 * 1000;

function getRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, {
      participants: new Map(),
      hostId: null,
      timeoutId: null,
      messages: [],
      msgCounter: 0,
      kicked: new Set(),
    });
  }
  return rooms.get(roomId);
}

// --- Broadcast to both WebSocket and SSE clients ------------------------
function broadcast(roomId, message, excludeId) {
  const room = rooms.get(roomId);
  if (!room) return;
  const data = JSON.stringify(message);
  room.participants.forEach((p, id) => {
    if (id !== excludeId) {
      try {
        if (p.ws) p.ws.send(data);
        else if (p.sseRes) p.sseRes.write(`data: ${data}\n\n`);
      } catch {}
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

// --- Leave logic (shared by WebSocket close & SSE close) ----------------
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

// --- Message store ------------------------------------------------------
function addMessage(roomId, msg) {
  const r = getRoom(roomId);
  r.msgCounter++;
  msg.id = r.msgCounter;
  msg._ts = Date.now();
  r.messages.unshift(msg);
  if (r.messages.length > 200) r.messages.length = 200;
}

function getNewMessages(roomId, sinceId) {
  const r = rooms.get(roomId);
  if (!r) return [];
  return r.messages.filter((m) => m.id > sinceId).reverse();
}

// --- Shared message-type handler (for WebSocket messages) ---------------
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
      try {
        if (target.ws) target.ws.send(JSON.stringify({ type: "room:kicked" }));
        else if (target.sseRes) target.sseRes.write(`data: ${JSON.stringify({ type: "room:kicked" })}\n\n`);
      } catch {}
      room.kicked.add(targetId);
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
        try {
          if (p.ws) p.ws.send(JSON.stringify({ type: "room:kicked" }));
          else if (p.sseRes) p.sseRes.write(`data: ${JSON.stringify({ type: "room:kicked" })}\n\n`);
        } catch {}
      });
      clearTimeout(room.timeoutId);
      rooms.delete(roomId);
    }
  }

  if (type === "clipboard:share") {
    const { roomId, name, code, language } = msg;
    const clipMsg = { type: "clipboard:new", name, code, language, timestamp: Date.now() };
    addMessage(roomId, clipMsg);
    broadcast(roomId, clipMsg, socketId);
  }

  if (type === "chat:message") {
    const { roomId, name, text } = msg;
    const chatMsg = { type: "chat:new", name, text, timestamp: Date.now() };
    addMessage(roomId, chatMsg);
    broadcast(roomId, chatMsg);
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
      try {
        if (target.ws) target.ws.send(JSON.stringify({ type: "webrtc:signal", from: socketId, signal }));
        else if (target.sseRes) target.sseRes.write(`data: ${JSON.stringify({ type: "webrtc:signal", from: socketId, signal })}\n\n`);
      } catch {}
    }
  }
}

// --- POST /api/ws handler (receives messages from clients) ----------------
function handleHttpPost(req, res) {
  let body = "";
  req.on("data", (chunk) => { body += chunk; });
  req.on("end", () => {
    try {
      const msg = JSON.parse(body);
      const { type } = msg;

      if (type === "chat:message") {
        const { roomId, name, text } = msg;
        const chatMsg = { type: "chat:new", name, text, timestamp: Date.now() };
        addMessage(roomId, chatMsg);
        broadcast(roomId, chatMsg);
      }

      else if (type === "clipboard:share") {
        const { roomId, name, code, language } = msg;
        const clipMsg = { type: "clipboard:new", name, code, language, timestamp: Date.now() };
        addMessage(roomId, clipMsg);
        broadcast(roomId, clipMsg);
      }

      else if (type === "admin:kick") {
        const { roomId, targetId } = msg;
        const room = rooms.get(roomId);
        if (room) {
          const target = room.participants.get(targetId);
          if (target) {
            try {
              if (target.ws) target.ws.send(JSON.stringify({ type: "room:kicked" }));
              else if (target.sseRes) target.sseRes.write(`data: ${JSON.stringify({ type: "room:kicked" })}\n\n`);
            } catch {}
            room.kicked.add(targetId);
            room.participants.delete(targetId);
            addMessage(roomId, { type: "room:system", text: `${target.name} was removed from the room` });
            broadcastParticipants(roomId);
            if (room.participants.size === 0) { room.hostId = null; scheduleDestruction(roomId, room); }
          }
        }
      }

      else if (type === "room:leave") {
        const { roomId, clientId } = msg;
        const room = rooms.get(roomId);
        if (room) {
          const entry = room.participants.get(clientId);
          if (entry) {
            room.participants.delete(clientId);
            if (entry.sseRes) { try { entry.sseRes.end(); } catch {} }
            if (room.hostId === clientId && room.participants.size > 0) {
              const nextHost = room.participants.entries().next().value;
              if (nextHost) {
                nextHost[1].isHost = true;
                room.hostId = nextHost[0];
                broadcast(roomId, { type: "room:host", hostId: nextHost[0] });
              }
            } else if (room.participants.size === 0) {
              room.hostId = null;
              scheduleDestruction(roomId, room);
            }
            broadcastParticipants(roomId);
            broadcast(roomId, { type: "room:system", text: `${entry.name} left the room` });
          }
        }
      }

      else if (type === "admin:transfer") {
        const { roomId, targetId } = msg;
        const room = rooms.get(roomId);
        if (room) {
          const target = room.participants.get(targetId);
          if (target) {
            room.participants.forEach((p) => { p.isHost = false; });
            target.isHost = true;
            room.hostId = targetId;
            broadcastParticipants(roomId);
            broadcast(roomId, { type: "room:host", hostId: targetId });
          }
        }
      }

      else if (type === "room:end") {
        const { roomId } = msg;
        broadcast(roomId, { type: "room:ended" });
        const room = rooms.get(roomId);
        if (room) {
          room.participants.forEach((p, id) => {
            try {
              if (p.ws) p.ws.send(JSON.stringify({ type: "room:kicked" }));
              else if (p.sseRes) p.sseRes.write(`data: ${JSON.stringify({ type: "room:kicked" })}\n\n`);
            } catch {}
          });
          clearTimeout(room.timeoutId);
          rooms.delete(roomId);
        }
      }

      else if (type === "room:share") {
        addMessage(msg.roomId, { type: "room:system", text: `${msg.name} started sharing their screen` });
      }

      else if (type === "room:unshare") {
        addMessage(msg.roomId, { type: "room:system", text: `${msg.name} stopped sharing their screen` });
      }

      else if (typeof type === "string" && type.startsWith("signal:")) {
        addMessage(msg.roomId, { type, from: msg.from || msg.clientId, data: msg.data, timestamp: Date.now() });
      }

      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("ok");
    } catch (e) {
      res.writeHead(400);
      res.end("bad request");
    }
  });
}

// --- GET /api/ws?sync=true handler (manual message fetch) --------------------
function handleSync(req, res) {
  const url = new URL(req.url, "http://localhost");
  const roomId = url.searchParams.get("roomId") || "unknown";
  const sinceId = parseInt(url.searchParams.get("sinceId") || "0", 10);
  const room = rooms.get(roomId);
  const allMsgs = room ? room.messages.filter((m) => m.id > sinceId).reverse() : [];
  res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-cache" });
  res.end(JSON.stringify({ messages: allMsgs }));
}

// --- GET /api/ws handler (SSE stream) --------------------------------------
function handleSse(req, res) {
  const url = new URL(req.url, "http://localhost");
  const roomId = url.searchParams.get("roomId") || "unknown";
  const clientId = url.searchParams.get("clientId") || crypto.randomUUID();
  const name = url.searchParams.get("name");
  const isHost = url.searchParams.get("isHost") === "true";

  // Handle join via SSE
  if (name) {
    const room = getRoom(roomId);
    if (room.timeoutId) { clearTimeout(room.timeoutId); room.timeoutId = null; }
    const count = room.participants.size;
    const isHostJoined = isHost || count === 0;
    room.participants.set(clientId, { sseRes: res, name, mic: true, camera: true, isHost: isHostJoined });
    if (isHostJoined) room.hostId = clientId;
    addMessage(roomId, { type: "room:system", text: `${name} joined the room` });
  }

  // SSE headers
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });

  // Send initial state
  const room = rooms.get(roomId);
  if (room) {
    const list = Array.from(room.participants.entries()).map(([id, p]) => [
      id,
      { name: p.name, mic: p.mic, camera: p.camera, isHost: p.isHost },
    ]);
    res.write(`data: ${JSON.stringify({ type: "room:participants", participants: list })}\n\n`);
    if (room.hostId) {
      res.write(`data: ${JSON.stringify({ type: "room:host", hostId: room.hostId })}\n\n`);
    }
  }

  let lastMsgId = 0;

  const poller = setInterval(() => {
    try {
      const newMsgs = getNewMessages(roomId, lastMsgId);
      for (const m of newMsgs) {
        if (m.id > lastMsgId) lastMsgId = m.id;
        if (
          ["room:system", "chat:new", "clipboard:new", "room:host", "room:ended"].includes(m.type) ||
          m.type.startsWith("signal:")
        ) {
          res.write(`data: ${JSON.stringify(m)}\n\n`);
        }
      }
      const r = rooms.get(roomId);
      if (r) {
        const list = Array.from(r.participants.entries()).map(([id, p]) => [
          id,
          { name: p.name, mic: p.mic, camera: p.camera, isHost: p.isHost },
        ]);
        res.write(`data: ${JSON.stringify({ type: "room:participants", participants: list })}\n\n`);
        if (r.kicked.has(clientId)) {
          res.write(`data: ${JSON.stringify({ type: "room:kicked" })}\n\n`);
        }
      }
    } catch {}
  }, 1500);

  const keepAlive = setInterval(() => {
    try { res.write(`data: ${JSON.stringify({ type: "ping" })}\n\n`); } catch {}
  }, 15000);

  req.on("close", () => {
    clearInterval(poller);
    clearInterval(keepAlive);
    leaveRoom(clientId, roomId);
  });
}

// --- Bootstrap --------------------------------------------------------
app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    // Intercept /api/ws directly — do NOT forward to Next.js Edge handler
    // because Edge-function module isolation prevents shared in-memory state.
    if (url.pathname === "/api/ws") {
      if (req.method === "GET") {
        if (url.searchParams.get("sync") === "true") {
          handleSync(req, res);
        } else {
          handleSse(req, res);
        }
      } else if (req.method === "POST") {
        handleHttpPost(req, res);
      } else {
        res.writeHead(405);
        res.end();
      }
    } else {
      handle(req, res);
    }
  });

  // WebSocket server on /api/ws (for screen-share signals, cursor, etc.)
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
  httpServer
    .listen(PORT, () => {
      console.log(`> PairSpace ready on http://localhost:${PORT}`);
    })
    .on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        console.log(`> Port ${PORT} occupied. Retrying on port ${PORT + 1}...`);
        httpServer.listen(PORT + 1);
      } else {
        console.error(err);
      }
    });
});
