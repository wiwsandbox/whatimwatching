// Server-side TMDB calls for actors. Only import from route handlers.

import type { ActorCredit, ActorDetail, ActorSearchResult } from "./actors";

const API_KEY = "78c87308e5caf2d13af3381e0e94958c";
const BASE_URL = "https://api.themoviedb.org/3";

async function tmdb<T>(endpoint: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${BASE_URL}${endpoint}`);
  url.searchParams.set("api_key", API_KEY);
  url.searchParams.set("language", "en-US");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), { next: { revalidate: 3600 } });
  if (!res.ok) throw new Error(`TMDB error: ${res.status}`);
  return res.json();
}

interface RawKnownFor { title?: string; name?: string }
interface RawPerson {
  id: number;
  name: string;
  profile_path: string | null;
  known_for_department?: string;
  known_for?: RawKnownFor[];
}

export async function searchActors(query: string): Promise<ActorSearchResult[]> {
  const data = await tmdb<{ results: RawPerson[] }>("/search/person", {
    query,
    include_adult: "false",
  });
  return (data.results ?? [])
    .filter((p) => p.known_for_department === "Acting")
    .map((p) => ({
      id: p.id,
      name: p.name,
      profile_path: p.profile_path ?? null,
      known_for: (p.known_for ?? [])
        .slice(0, 2)
        .map((k) => k.title || k.name)
        .filter(Boolean)
        .join(" · "),
    }));
}

interface RawCredit {
  id: number;
  media_type: "movie" | "tv";
  title?: string;
  name?: string;
  character?: string;
  poster_path: string | null;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
  vote_count?: number;
  episode_count?: number;
}

const SELF_RE = /^\s*(self|himself|herself)\b/i;
const EXCLUDED_TV_GENRES = new Set([10767, 10763]); // Talk, News

export async function getActorDetail(id: number): Promise<ActorDetail> {
  const data = await tmdb<{
    id: number;
    name: string;
    profile_path: string | null;
    birthday: string | null;
    place_of_birth: string | null;
    biography: string;
    combined_credits?: { cast?: RawCredit[] };
  }>(`/person/${id}`, { append_to_response: "combined_credits" });

  const today = new Date().toISOString().slice(0, 10);
  const seen = new Set<string>();
  const released: (ActorCredit & { vote_count: number })[] = [];
  const upcoming: ActorCredit[] = [];

  for (const c of data.combined_credits?.cast ?? []) {
    if (c.media_type !== "movie" && c.media_type !== "tv") continue;
    if (c.character && SELF_RE.test(c.character)) continue;
    if (c.media_type === "tv" && c.genre_ids?.some((g) => EXCLUDED_TV_GENRES.has(g))) continue;
    const key = `${c.media_type}-${c.id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const date = c.release_date || c.first_air_date || "";
    const credit: ActorCredit = {
      id: c.id,
      media_type: c.media_type,
      title: c.title || c.name || "Untitled",
      year: date.slice(0, 4),
      character: c.character ?? "",
      poster_path: c.poster_path ?? null,
      ...(c.media_type === "tv" && c.episode_count != null ? { episode_count: c.episode_count } : {}),
    };
    if (date && date <= today) released.push({ ...credit, vote_count: c.vote_count ?? 0 });
    else upcoming.push(credit);
  }

  released.sort((a, b) => b.vote_count - a.vote_count);
  upcoming.sort((a, b) => (a.year || "9999").localeCompare(b.year || "9999"));

  return {
    id: data.id,
    name: data.name,
    profile_path: data.profile_path ?? null,
    birthday: data.birthday ? data.birthday.slice(0, 4) : null,
    place_of_birth: data.place_of_birth ?? null,
    biography: data.biography ?? "",
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    released: released.map(({ vote_count, ...rest }) => rest),
    upcoming,
  };
}
