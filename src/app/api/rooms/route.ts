import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { createRoom } from "@/lib/room-store";

export async function POST(req: Request) {
  const { hostId } = await req.json();

  if (!hostId) {
    return NextResponse.json({ error: "hostId is required" }, { status: 400 });
  }

  const code = nanoid(4).toLowerCase();
  createRoom(code, hostId);

  return NextResponse.json({ code }, { status: 201 });
}
