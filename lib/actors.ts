// Shared types for the Favorite Actors feature (safe to import from client and server).

import type { MediaType } from "./types";

export interface ActorSearchResult {
  id: number;
  name: string;
  profile_path: string | null;
  known_for: string;
}

export interface ActorCredit {
  id: number;
  media_type: MediaType;
  title: string;
  year: string;
  character: string;
  poster_path: string | null;
  episode_count?: number;
}

export interface ActorDetail {
  id: number;
  name: string;
  profile_path: string | null;
  birthday: string | null; // year only
  place_of_birth: string | null;
  biography: string;
  released: ActorCredit[];
  upcoming: ActorCredit[];
}

export interface FavoriteActor {
  tmdb_person_id: number;
  name: string;
  profile_path: string | null;
  position: number;
}

export type ActorEventSource = "own_profile" | "friend_profile";
