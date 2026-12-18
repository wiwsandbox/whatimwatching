import { NextRequest, NextResponse } from "next/server";
import { getActorDetail } from "@/lib/tmdbActors";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/actors/[id]">) {
  const { id } = await ctx.params;
  const personId = Number(id);
  if (!Number.isInteger(personId) || personId <= 0) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  try {
    return NextResponse.json(await getActorDetail(personId));
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
