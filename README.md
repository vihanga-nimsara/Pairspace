# PairSpace

Meet. Code. Share. Ask AI.

A small pair-programming app: instant rooms, a live "someone just copied
code" feed, chat, and an AI panel — no full collaborative editor, no huge
infra. See `pairspace-homepage.html` and `pairspace-session.html` for the
visual reference this scaffold is wired towards.

## Setup

```bash
npm install
cp .env.example .env
npm run db:push      # creates dev.db from prisma/schema.prisma
npx prisma db seed   # creates a demo user so "Start Session" works
npm run dev          # starts the custom server (Next.js + Socket.IO) on :3000
```

Open two browser windows on the same room URL (e.g. `/session/abcd`) to see
chat and clipboard sharing sync live between them.

## What's actually wired up

- **Create/join a room** — `POST /api/rooms`, `GET /api/rooms/:roomId`, backed by Prisma/SQLite
- **Realtime chat** — Socket.IO, `src/server/socketHandlers.js`
- **Clipboard share feed** — same socket layer; the session page has a
  textarea standing in for real clipboard capture (see below)
- **Presence** — who's in the room, mic/camera flags (UI for mic/camera
  toggling isn't hooked up yet, just the data shape)
- **Data model** — `prisma/schema.prisma` covers rooms, participants,
  clipboard history, chat, and a shared notes doc

## What's intentionally stubbed

- **Auth** — every request uses a hardcoded `demo-user`. Drop in Clerk or
  Better Auth and swap `DEMO_HOST_ID`/`DEMO_NAME` for the real session user.
- **Real clipboard capture** — a web page can't read your OS clipboard from
  VS Code. The realistic path is a tiny Electron tray app or browser
  extension that listens for copy events and POSTs to the same
  `clipboard:share` socket event the textarea uses now.
- **WebRTC video** — `webrtc:signal` relay exists on the server, but there's
  no peer connection code on the client yet. This is the fiddliest piece;
  save it for last.
- **AI panel** — the command list (Explain, Optimize, Find bug, etc.) is UI
  only. Wire each button to a route that sends the selected code + prompt to
  the Claude or OpenAI API.
- **Whiteboard, Monaco editor, GitHub/PR integration** — all "later" items
  from the original spec, not started.

## Suggested build order

1. Auth (Clerk is fastest to bolt on)
2. Swap the clipboard textarea for a real capture mechanism
3. AI panel — wire one button (Explain) end to end before doing the rest
4. WebRTC video, since everything else demos fine without it
5. Polish: floating video tiles, live cursor captions, session summary
