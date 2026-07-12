import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const rooms = await prisma.room.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      host: { select: { name: true } },
      _count: { select: { participants: true, clipboardLogs: true } },
    },
  });

  return NextResponse.json(
    rooms.map((r) => ({
      code: r.code,
      hostName: r.host.name,
      createdAt: r.createdAt,
      endedAt: r.endedAt,
      participantCount: r._count.participants,
      shareCount: r._count.clipboardLogs,
    }))
  );
}
