import { NextRequest, NextResponse } from "next/server";
import { searchActors } from "@/lib/tmdbActors";

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("query") ?? "").trim();
  if (query.length < 2) return NextResponse.json({ results: [] });
  try {
    return NextResponse.json({ results: await searchActors(query) });
  } catch {
    return NextResponse.json({ results: [] }, { status: 502 });
  }
}
