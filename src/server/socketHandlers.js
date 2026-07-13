// In-memory presence per room. Swap for Redis if you ever run more than
// one server instance — for a single-instance fun project this is enough.
const rooms = new Map(); // roomId -> { participants: Map<socketId, { name, mic, camera, isHost }>, hostId: string|null, timeoutId: null|NodeJS.Timeout }

const GRACE_PERIOD_MS = 4 * 60 * 1000; // 4 minutes

function getRoomState(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, { participants: new Map(), hostId: null, timeoutId: null });
  }
  return rooms.get(roomId);
}

function scheduleDestruction(roomId, state) {
  state.timeoutId = setTimeout(() => {
    rooms.delete(roomId);
  }, GRACE_PERIOD_MS);
}

function registerSocketHandlers(io) {
  function broadcastParticipants(roomId) {
    const state = getRoomState(roomId);
    io.to(roomId).emit("room:participants", Array.from(state.participants.entries()));
  }
  io.on("connection", (socket) => {
    let currentRoom = null;

    // --- presence ---------------------------------------------------
    socket.on("room:join", ({ roomId, name, isHost }) => {
      const state = getRoomState(roomId);

      // Abort self-destruct if a reconnection revives the room
      if (state.timeoutId) {
        clearTimeout(state.timeoutId);
        state.timeoutId = null;
      }

      currentRoom = roomId;
      socket.join(roomId);

      const isHostJoined = isHost === true || state.participants.size === 0;
      state.participants.set(socket.id, { name, mic: true, camera: true, isHost: isHostJoined });

      if (isHostJoined) {
        state.hostId = socket.id;
      }

      broadcastParticipants(roomId);
      socket.emit("room:host", state.hostId);
      socket.to(roomId).emit("room:system", `${name} joined the room`);
    });

    socket.on("room:leave", () => {
      leaveCurrentRoom(socket, currentRoom);
      currentRoom = null;
    });

    socket.on("disconnect", () => {
      leaveCurrentRoom(socket, currentRoom);
    });

    socket.on("presence:update", ({ mic, camera }) => {
      if (!currentRoom) return;
      const state = getRoomState(currentRoom);
      const entry = state.participants.get(socket.id);
      if (entry) {
        Object.assign(entry, { mic, camera });
        broadcastParticipants(currentRoom);
      }
    });

    // --- admin: kick a participant ------------------------------------
    socket.on("admin:kick", ({ targetId }) => {
      if (!currentRoom) return;
      const state = getRoomState(currentRoom);
      if (state.hostId !== socket.id) return;
      const target = state.participants.get(targetId);
      if (!target || target.isHost) return;
      io.to(targetId).emit("room:kicked");
      io.to(targetId).emit("room:system", "You were removed from the room by the host.");
      const sock = io.sockets.sockets.get(targetId);
      if (sock) {
        sock.leave(currentRoom);
        state.participants.delete(targetId);
        broadcastParticipants(currentRoom);
        io.to(currentRoom).emit("room:system", `${target.name} was removed by the host.`);
      }
    });

    // --- admin: transfer host -----------------------------------------
    socket.on("admin:transfer", ({ targetId }) => {
      if (!currentRoom) return;
      const state = getRoomState(currentRoom);
      if (state.hostId !== socket.id) return;
      const target = state.participants.get(targetId);
      if (!target) return;
      const oldHost = state.participants.get(state.hostId);
      if (oldHost) oldHost.isHost = false;
      target.isHost = true;
      state.hostId = targetId;
      broadcastParticipants(currentRoom);
      io.to(currentRoom).emit("room:host", targetId);
      io.to(currentRoom).emit("room:system", `${target.name} is now the host.`);
    });

    // --- host ends session -----------------------------------------
    socket.on("room:end", ({ roomId }) => {
      if (!currentRoom || currentRoom !== roomId) return;
      const state = getRoomState(roomId);
      if (state.hostId !== socket.id) return;
      io.to(roomId).emit("room:ended");
      state.participants.forEach((_, sid) => {
        io.to(sid).emit("room:kicked");
      });
      clearTimeout(state.timeoutId);
      rooms.delete(roomId);
    });

    // --- clipboard share (the signature feature) ---------------------
    socket.on("clipboard:share", ({ roomId, name, code, language }) => {
      io.to(roomId).emit("clipboard:new", {
        name,
        code,
        language,
        timestamp: Date.now(),
      });
    });

    // --- chat ----------------------------------------------------------
    socket.on("chat:message", ({ roomId, name, text }) => {
      io.to(roomId).emit("chat:new", { name, text, timestamp: Date.now() });
    });

    // --- live cursor ("John is looking at line 45") -------------------
    socket.on("cursor:move", ({ roomId, name, line, file }) => {
      socket.to(roomId).emit("cursor:update", { name, line, file });
    });

    // --- WebRTC signaling relay ---------------------------------------
    socket.on("webrtc:signal", ({ roomId, targetId, signal }) => {
      io.to(targetId).emit("webrtc:signal", { from: socket.id, signal });
    });

    function leaveCurrentRoom(sock, roomId) {
      if (!roomId) return;
      const state = getRoomState(roomId);
      const entry = state.participants.get(sock.id);
      state.participants.delete(sock.id);

      // If host left, transfer to next participant
      if (state.hostId === sock.id && state.participants.size > 0) {
        const nextHost = state.participants.entries().next().value;
        if (nextHost) {
          nextHost[1].isHost = true;
          state.hostId = nextHost[0];
          io.to(roomId).emit("room:host", nextHost[0]);
          io.to(roomId).emit("room:system", `${nextHost[1].name} is now the host.`);
        }
      } else if (state.participants.size === 0) {
        state.hostId = null;
        scheduleDestruction(roomId, state);
      }

      sock.leave(roomId);
      broadcastParticipants(roomId);
      if (entry) io.to(roomId).emit("room:system", `${entry.name} left the room`);
    }
  });
}

module.exports = { registerSocketHandlers };
