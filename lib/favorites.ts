// One interface over favorite actors, movies and TV shows, so the profile row
// and the manage sheet can be shared. Actors delegate to lib/favoriteActors.ts
// unchanged; movies/TV use the favorite_titles table.

import { getClient } from "./supabase/client";
import {
  addFavoriteActor,
  fetchFavoriteActors,
  removeFavoriteActor,
  reorderFavoriteActors,
} from "./favoriteActors";
import type { ActorSearchResult, FavoriteActor } from "./actors";

export type FavoriteTitleType = "movie" | "tv";
export type FavoriteKind = "actor" | FavoriteTitleType;

export interface TitleSearchResult {
  id: number;
  title: string;
  year: string;
  poster_path: string | null;
}

/** A saved favorite, whatever its kind. `id` is the TMDB person/movie/show id. */
export interface FavoriteEntry {
  id: number;
  label: string;
  image: string | null;
  position: number;
}

/** A search result, whatever its kind. */
export interface FavoriteHit {
  id: number;
  label: string;
  image: string | null;
  subtitle: string;
}

export const actorToEntry = (a: FavoriteActor): FavoriteEntry => ({
  id: a.tmdb_person_id,
  label: a.name,
  image: a.profile_path,
  position: a.position,
});

export async function fetchActorEntries(userId: string): Promise<FavoriteEntry[]> {
  return (await fetchFavoriteActors(userId)).map(actorToEntry);
}

/** Both title lists for a user in ONE query. */
export async function fetchTitleEntries(userId: string): Promise<Record<FavoriteTitleType, FavoriteEntry[]>> {
  const { data } = await getClient()
    .from("favorite_titles")
    .select("media_type, tmdb_id, title, poster_path, position")
    .eq("user_id", userId)
    .order("position", { ascending: true });
  const out: Record<FavoriteTitleType, FavoriteEntry[]> = { movie: [], tv: [] };
  for (const r of data ?? []) {
    const type = r.media_type as FavoriteTitleType;
    if (type !== "movie" && type !== "tv") continue;
    out[type].push({ id: r.tmdb_id, label: r.title, image: r.poster_path, position: r.position });
  }
  return out;
}

export async function searchFavorites(kind: FavoriteKind, query: string, signal: AbortSignal): Promise<FavoriteHit[]> {
  const q = encodeURIComponent(query);
  if (kind === "actor") {
    const res = await fetch(`/api/actors/search?query=${q}`, { signal });
    const json = await res.json();
    return ((json.results ?? []) as ActorSearchResult[]).map((r) => ({
      id: r.id,
      label: r.name,
      image: r.profile_path,
      subtitle: r.known_for,
    }));
  }
  const res = await fetch(`/api/titles/search?type=${kind}&query=${q}`, { signal });
  const json = await res.json();
  return ((json.results ?? []) as TitleSearchResult[]).map((r) => ({
    id: r.id,
    label: r.title,
    image: r.poster_path,
    subtitle: r.year,
  }));
}

function logTitleEvent(
  userId: string,
  eventType: "title_unfavorited" | "title_reordered",
  mediaType: FavoriteTitleType,
  tmdbId: number,
  extra?: Record<string, unknown>
) {
  getClient()
    .from("events")
    .insert({ user_id: userId, event_type: eventType, metadata: { media_type: mediaType, tmdb_id: tmdbId, ...extra } })
    .then(() => {}, () => {});
}

export async function addFavorite(
  kind: FavoriteKind,
  userId: string,
  hit: FavoriteHit,
  position: number
): Promise<{ error: string | null }> {
  if (kind === "actor") {
    return addFavoriteActor(
      userId,
      { id: hit.id, name: hit.label, profile_path: hit.image, known_for: hit.subtitle },
      position
    );
  }
  // Server route validates the id against TMDB for this media type, then inserts
  // and logs title_favorited.
  const res = await fetch("/api/favorite-titles", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ media_type: kind, tmdb_id: hit.id, position }),
  });
  if (res.ok) return { error: null };
  const json = await res.json().catch(() => ({}));
  return { error: json.error ?? "Could not add" };
}

export async function removeFavorite(kind: FavoriteKind, userId: string, id: number): Promise<{ error: string | null }> {
  if (kind === "actor") return removeFavoriteActor(userId, id);
  const { error } = await getClient().rpc("remove_favorite_title", { p_media_type: kind, p_tmdb_id: id });
  if (error) return { error: error.message };
  logTitleEvent(userId, "title_unfavorited", kind, id);
  return { error: null };
}

export async function reorderFavorites(
  kind: FavoriteKind,
  userId: string,
  ids: number[],
  moved: { id: number; fromPosition: number; toPosition: number }
): Promise<{ error: string | null }> {
  if (kind === "actor") {
    return reorderFavoriteActors(userId, ids, {
      personId: moved.id,
      fromPosition: moved.fromPosition,
      toPosition: moved.toPosition,
    });
  }
  const { error } = await getClient().rpc("reorder_favorite_titles", { p_media_type: kind, p_tmdb_ids: ids });
  if (error) return { error: error.message };
  logTitleEvent(userId, "title_reordered", kind, moved.id, {
    from_position: moved.fromPosition,
    to_position: moved.toPosition,
  });
  return { error: null };
}
