import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { prisma } from "@/lib/prisma";

// POST /api/rooms  { hostId }  -> { code }
export async function POST(req: Request) {
  const { hostId } = await req.json();

  if (!hostId) {
    return NextResponse.json({ error: "hostId is required" }, { status: 400 });
  }

  const code = nanoid(4).toLowerCase();

  const room = await prisma.room.create({
    data: { code, hostId },
  });

  return NextResponse.json({ code: room.code }, { status: 201 });
}
