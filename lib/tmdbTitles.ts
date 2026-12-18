// Server-side TMDB calls for favorite movies / TV shows. Only import from route handlers.

import type { FavoriteTitleType, TitleSearchResult } from "./favorites";

const API_KEY = "78c87308e5caf2d13af3381e0e94958c";
const BASE_URL = "https://api.themoviedb.org/3";

export function isTitleType(v: unknown): v is FavoriteTitleType {
  return v === "movie" || v === "tv";
}

async function tmdb<T>(endpoint: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${BASE_URL}${endpoint}`);
  url.searchParams.set("api_key", API_KEY);
  url.searchParams.set("language", "en-US");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), { next: { revalidate: 3600 } });
  if (!res.ok) throw new Error(`TMDB error: ${res.status}`);
  return res.json();
}

interface RawTitle {
  id: number;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path: string | null;
}

function toResult(r: RawTitle): TitleSearchResult {
  const date = r.release_date || r.first_air_date || "";
  return {
    id: r.id,
    title: r.title || r.name || "Untitled",
    year: date ? date.slice(0, 4) : "",
    poster_path: r.poster_path ?? null,
  };
}

export async function searchTitles(type: FavoriteTitleType, query: string): Promise<TitleSearchResult[]> {
  const data = await tmdb<{ results: RawTitle[] }>(`/search/${type}`, { query, include_adult: "false" });
  return (data.results ?? []).map(toResult);
}

/** Looks the id up under the given type. Throws if TMDB has no such movie/show. */
export async function getTitleBasics(type: FavoriteTitleType, id: number): Promise<TitleSearchResult> {
  return toResult(await tmdb<RawTitle>(`/${type}/${id}`));
}
