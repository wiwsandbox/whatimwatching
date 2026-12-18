import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getTitleBasics, isTitleType } from "@/lib/tmdbTitles";

// Adds a favorite movie or show. The id is checked against TMDB under the
// requested media_type, and title/poster/year come from TMDB rather than the
// client, so a TV show can't be saved into the movie list (or vice versa).
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const mediaType = body?.media_type;
  const tmdbId = Number(body?.tmdb_id);
  const position = Number(body?.position);
  if (!isTitleType(mediaType)) return NextResponse.json({ error: "media_type must be movie or tv" }, { status: 400 });
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return NextResponse.json({ error: "Invalid tmdb_id" }, { status: 400 });
  if (!Number.isInteger(position) || position < 1 || position > 5) {
    return NextResponse.json({ error: "Invalid position" }, { status: 400 });
  }

  let basics;
  try {
    basics = await getTitleBasics(mediaType, tmdbId);
  } catch {
    return NextResponse.json({ error: `Not a valid ${mediaType === "tv" ? "TV show" : "movie"}` }, { status: 400 });
  }

  const { error } = await supabase.from("favorite_titles").insert({
    user_id: user.id,
    media_type: mediaType,
    tmdb_id: tmdbId,
    title: basics.title,
    poster_path: basics.poster_path,
    year: basics.year ? Number(basics.year) : null,
    position,
  });
  if (error) {
    const status = error.message.includes("limit") ? 409 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }

  await supabase
    .from("events")
    .insert({ user_id: user.id, event_type: "title_favorited", metadata: { media_type: mediaType, tmdb_id: tmdbId } })
    .then(() => {}, () => {});

  return NextResponse.json({ ok: true, title: basics });
}
