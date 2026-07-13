import { NextResponse } from "next/server";
import { getRoom } from "@/lib/room-store";

export async function GET(_req: Request, props: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await props.params;
  const room = getRoom(roomId);

  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  return NextResponse.json({
    code: room.code,
    hostName: room.hostName,
    createdAt: room.createdAt,
  });
}
