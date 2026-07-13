// In-memory room store — replaces Prisma for the deployed app.
// Room codes live here momentarily; the WebSocket handler at /api/ws
// manages active session state separately. This store exists only so
// POST /api/rooms can hand out a code before the WebSocket connects.

const rooms = new Map<string, { code: string; hostName: string; createdAt: Date }>();

export function createRoom(code: string, hostName: string) {
  const entry = { code, hostName, createdAt: new Date() };
  rooms.set(code, entry);
  return entry;
}

export function getRoom(code: string) {
  return rooms.get(code) ?? null;
}

export function getAllRooms() {
  return Array.from(rooms.values()).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
