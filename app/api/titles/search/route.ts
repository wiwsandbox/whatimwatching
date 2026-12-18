import { NextRequest, NextResponse } from "next/server";
import { isTitleType, searchTitles } from "@/lib/tmdbTitles";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const type = sp.get("type");
  const query = (sp.get("query") ?? "").trim();
  if (!isTitleType(type)) return NextResponse.json({ error: "type must be movie or tv" }, { status: 400 });
  if (query.length < 2) return NextResponse.json({ results: [] });
  try {
    return NextResponse.json({ results: await searchTitles(type, query) });
  } catch {
    return NextResponse.json({ results: [] }, { status: 502 });
  }
}
