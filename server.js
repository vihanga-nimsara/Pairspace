// Custom server: Next.js + Socket.IO on one HTTP server.
// We need this instead of plain `next dev` because the realtime features
// (video signaling, clipboard share, chat, live cursor) all ride on one
// persistent Socket.IO connection per room, which Next's default serverless
// routes can't hold open.

const { createServer } = require("http");
const next = require("next");
const { Server } = require("socket.io");
const { registerSocketHandlers } = require("./src/server/socketHandlers.js");

const dev = process.env.NODE_ENV !== "production";
const port = process.env.PORT || 3000;
const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => handle(req, res));

  const io = new Server(httpServer, {
    path: "/socket.io",
    cors: { origin: "*" },
  });

  registerSocketHandlers(io);

  httpServer.listen(port, () => {
    console.log(`> PairSpace ready on http://localhost:${port}`);
  });
});
