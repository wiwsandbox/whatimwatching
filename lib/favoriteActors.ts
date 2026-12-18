"use client";

import { getClient } from "./supabase/client";
import type { ActorEventSource, ActorSearchResult, FavoriteActor } from "./actors";

export const MAX_FAVORITE_ACTORS = 5;

export async function fetchFavoriteActors(userId: string): Promise<FavoriteActor[]> {
  const { data, error } = await getClient()
    .from("favorite_actors")
    .select("tmdb_person_id, name, profile_path, position")
    .eq("user_id", userId)
    .order("position", { ascending: true });
  if (error || !data) return [];
  return data as FavoriteActor[];
}

export async function logActorEvent(
  userId: string,
  eventType: "actor_favorited" | "actor_unfavorited" | "actor_reordered" | "actor_page_viewed",
  tmdbPersonId: number,
  // null when the visit didn't come from a profile (e.g. a shared link)
  source: ActorEventSource | null,
  extra?: Record<string, unknown>
) {
  await getClient()
    .from("events")
    .insert({ user_id: userId, event_type: eventType, metadata: { tmdb_person_id: tmdbPersonId, source, ...extra } })
    .then(() => {}, () => {});
}

export async function addFavoriteActor(
  userId: string,
  actor: ActorSearchResult,
  position: number
): Promise<{ error: string | null }> {
  const { error } = await getClient().from("favorite_actors").insert({
    user_id: userId,
    tmdb_person_id: actor.id,
    name: actor.name,
    profile_path: actor.profile_path,
    position,
  });
  if (error) return { error: error.message };
  logActorEvent(userId, "actor_favorited", actor.id, "own_profile");
  return { error: null };
}

export async function removeFavoriteActor(userId: string, personId: number): Promise<{ error: string | null }> {
  const { error } = await getClient().rpc("remove_favorite_actor", { p_person_id: personId });
  if (error) return { error: error.message };
  logActorEvent(userId, "actor_unfavorited", personId, "own_profile");
  return { error: null };
}

export async function reorderFavoriteActors(
  userId: string,
  personIds: number[],
  moved: { personId: number; fromPosition: number; toPosition: number }
): Promise<{ error: string | null }> {
  const { error } = await getClient().rpc("reorder_favorite_actors", { p_person_ids: personIds });
  if (error) return { error: error.message };
  logActorEvent(userId, "actor_reordered", moved.personId, "own_profile", {
    from_position: moved.fromPosition,
    to_position: moved.toPosition,
  });
  return { error: null };
}

/** "You share A and B" / "You share A" / "You share 3 favorites" / null */
export function sharedFavoritesLine(shared: string[]): string | null {
  if (shared.length === 0) return null;
  if (shared.length === 1) return `You share ${shared[0]}`;
  if (shared.length === 2) return `You share ${shared[0]} and ${shared[1]}`;
  return `You share ${shared.length} favorites`;
}
