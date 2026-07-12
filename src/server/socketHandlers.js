// In-memory presence per room. Swap for Redis if you ever run more than
// one server instance — for a single-instance fun project this is enough.
const rooms = new Map(); // roomId -> Map<socketId, { name, mic, camera }>

function getRoomState(roomId) {
  if (!rooms.has(roomId)) rooms.set(roomId, new Map());
  return rooms.get(roomId);
}

function registerSocketHandlers(io) {
  io.on("connection", (socket) => {
    let currentRoom = null;

    // --- presence ---------------------------------------------------
    socket.on("room:join", ({ roomId, name }) => {
      currentRoom = roomId;
      socket.join(roomId);

      const state = getRoomState(roomId);
      state.set(socket.id, { name, mic: true, camera: true });

      io.to(roomId).emit("room:participants", Array.from(state.entries()));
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
      const entry = state.get(socket.id);
      if (entry) {
        Object.assign(entry, { mic, camera });
        io.to(currentRoom).emit("room:participants", Array.from(state.entries()));
      }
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
    // Actual video/audio never touches this server — only the offer/answer/
    // ICE candidates do, so peers can find each other and connect directly.
    socket.on("webrtc:signal", ({ roomId, targetId, signal }) => {
      io.to(targetId).emit("webrtc:signal", { from: socket.id, signal });
    });

    function leaveCurrentRoom(sock, roomId) {
      if (!roomId) return;
      const state = getRoomState(roomId);
      const entry = state.get(sock.id);
      state.delete(sock.id);
      sock.leave(roomId);
      io.to(roomId).emit("room:participants", Array.from(state.entries()));
      if (entry) io.to(roomId).emit("room:system", `${entry.name} left the room`);
    }
  });
}

module.exports = { registerSocketHandlers };
