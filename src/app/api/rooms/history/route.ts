import { NextResponse } from "next/server";
import { getAllRooms } from "@/lib/room-store";

export async function GET() {
  return NextResponse.json(getAllRooms());
}
