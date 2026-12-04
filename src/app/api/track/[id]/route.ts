import { NextRequest } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const db = process.env.DB;

  return Response.json({
    message: "Track id: " + id
  });
}