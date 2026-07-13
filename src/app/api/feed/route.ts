export const runtime = "edge";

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

const memStore = new Map<string, any>();

function room(roomId: string) {
  if (!memStore.has(roomId)) {
    memStore.set(roomId, { messages: [] as any[] });
  }
  return memStore.get(roomId);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const roomId = searchParams.get("roomId") || "";
  const since = parseInt(searchParams.get("since") || "0");

  const local = room(roomId).messages.filter((m: any) => m.type === "clipboard:new" && m.id > since);

  if (!hasRedis) return new Response(JSON.stringify(local));

  try {
    const raw: string[] = await redisCmd("LRANGE", `msgs:${roomId}`, "0", "-1") || [];
    const fromRedis: any[] = [];
    for (const s of raw) {
      try {
        const m = JSON.parse(s as string);
        if (m.type === "clipboard:new" && m.id > since) fromRedis.push(m);
      } catch {}
    }

    const seen = new Set(local.map((m: any) => m.id));
    const merged = [...local];
    for (const m of fromRedis) {
      if (!seen.has(m.id)) {
        merged.push(m);
        seen.add(m.id);
        room(roomId).messages.unshift(m);
      }
    }
    merged.sort((a: any, b: any) => a.id - b.id);
    return new Response(JSON.stringify(merged));
  } catch {
    return new Response(JSON.stringify(local));
  }
}
