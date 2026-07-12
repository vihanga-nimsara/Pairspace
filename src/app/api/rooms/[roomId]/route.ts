import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// GET /api/rooms/:roomId  -> room info, or 404 if the code doesn't exist / has ended
export async function GET(_req: Request, { params }: { params: { roomId: string } }) {
  const room = await prisma.room.findUnique({
    where: { code: params.roomId },
    include: { host: { select: { name: true } } },
  });

  if (!room || room.endedAt) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  return NextResponse.json({
    code: room.code,
    hostName: room.host.name,
    createdAt: room.createdAt,
  });
}
