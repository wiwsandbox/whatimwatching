"use client";

import Link from "next/link";
import ActorHeadshot from "@/components/ActorHeadshot";
import { MAX_FAVORITE_ACTORS, sharedFavoritesLine } from "@/lib/favoriteActors";
import type { ActorEventSource, FavoriteActor } from "@/lib/actors";

const HEADSHOT = 58;

const cardStyle = {
  background: "var(--surface)",
  border: "0.5px solid var(--border)",
  boxShadow: "0 2px 12px rgba(180,100,80,0.06)",
};

const labelClass = "text-[10px] font-semibold uppercase tracking-[0.08em]";

function DashedCircle({ plus = false, faded = false }: { plus?: boolean; faded?: boolean }) {
  return (
    <div
      className="rounded-full flex items-center justify-center flex-shrink-0"
      style={{
        width: HEADSHOT,
        height: HEADSHOT,
        border: `1.5px dashed ${plus ? "#ff5757" : "var(--text-muted)"}`,
        opacity: faded ? 0.4 : 1,
      }}
    >
      {plus && (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <path d="M9 3V15M3 9H15" stroke="#ff5757" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}

function ActorSlot({ actor, source, ring }: { actor: FavoriteActor; source: ActorEventSource; ring: boolean }) {
  return (
    <Link
      href={`/actor/${actor.tmdb_person_id}?source=${source}`}
      className="flex flex-col items-center gap-1.5 min-w-0 active:opacity-70"
      style={{ textDecoration: "none", minHeight: 44 }}
    >
      <ActorHeadshot path={actor.profile_path} name={actor.name} size={HEADSHOT} ring={ring} />
      <span
        className="text-[12px] font-semibold text-center leading-tight line-clamp-2 w-full break-words"
        style={{ color: "var(--text-primary)" }}
      >
        {actor.name}
      </span>
    </Link>
  );
}

export function OwnFavoriteActors({
  actors,
  onOpenSheet,
}: {
  actors: FavoriteActor[] | null;
  onOpenSheet: () => void;
}) {
  const header = (
    <div className="flex items-center justify-between mb-2 px-1">
      <p className={labelClass} style={{ color: "var(--text-secondary)" }}>Favorite actors</p>
      <button
        onClick={onOpenSheet}
        className="text-xs font-semibold -my-3 px-2 min-h-[44px]"
        style={{ color: "#ff5757" }}
      >
        Edit
      </button>
    </div>
  );

  if (actors === null) {
    return (
      <div>
        {header}
        <div className="p-4 rounded-2xl grid grid-cols-5 gap-2" style={cardStyle}>
          {Array.from({ length: MAX_FAVORITE_ACTORS }).map((_, i) => (
            <div key={i} className="flex flex-col items-center gap-1.5">
              <div className="rounded-full animate-pulse" style={{ width: HEADSHOT, height: HEADSHOT, background: "var(--surface-2)" }} />
              <div className="h-[30px]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (actors.length === 0) {
    return (
      <div>
        {header}
        <button onClick={onOpenSheet} className="w-full p-4 rounded-2xl text-left active:opacity-80" style={cardStyle}>
          <div className="grid grid-cols-5 gap-2 justify-items-center">
            {Array.from({ length: MAX_FAVORITE_ACTORS }).map((_, i) => (
              <DashedCircle key={i} plus={i === 0} />
            ))}
          </div>
          <p className="text-xs text-center mt-3" style={{ color: "var(--text-secondary)" }}>
            Pick your top 5 actors. Your friends will see them on your profile.
          </p>
        </button>
      </div>
    );
  }

  return (
    <div>
      {header}
      <div className="p-4 rounded-2xl grid grid-cols-5 gap-2 items-start" style={cardStyle}>
        {Array.from({ length: MAX_FAVORITE_ACTORS }).map((_, i) => {
          const actor = actors[i];
          if (actor) return <ActorSlot key={actor.tmdb_person_id} actor={actor} source="own_profile" ring={false} />;
          if (i === actors.length) {
            return (
              <button key="add" onClick={onOpenSheet} className="flex flex-col items-center gap-1.5 active:opacity-70">
                <DashedCircle plus />
                <span className="text-[12px] font-semibold" style={{ color: "#ff5757" }}>Add</span>
              </button>
            );
          }
          return (
            <div key={`empty-${i}`} className="flex flex-col items-center">
              <DashedCircle faded />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FriendFavoriteActors({
  actors,
  friendName,
  viewerFavoriteIds,
}: {
  actors: FavoriteActor[] | null;
  friendName: string;
  viewerFavoriteIds: Set<number>;
}) {
  const header = (
    <p className={`${labelClass} mb-2 px-1`} style={{ color: "var(--text-secondary)" }}>
      {friendName}&rsquo;s favorite actors
    </p>
  );

  if (actors === null) {
    return (
      <div className="mb-5">
        {header}
        <div className="p-4 rounded-2xl grid grid-cols-5 gap-2" style={cardStyle}>
          {Array.from({ length: MAX_FAVORITE_ACTORS }).map((_, i) => (
            <div key={i} className="flex flex-col items-center gap-1.5">
              <div className="rounded-full animate-pulse" style={{ width: HEADSHOT, height: HEADSHOT, background: "var(--surface-2)" }} />
              <div className="h-[30px]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (actors.length === 0) {
    return (
      <div className="mb-5">
        {header}
        <div className="px-4 py-3.5 rounded-2xl" style={cardStyle}>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            {friendName} hasn&rsquo;t picked favorite actors yet.
          </p>
        </div>
      </div>
    );
  }

  const shared = actors.filter((a) => viewerFavoriteIds.has(a.tmdb_person_id)).map((a) => a.name);
  const sharedLine = sharedFavoritesLine(shared);

  return (
    <div className="mb-5">
      {header}
      <div className="p-4 rounded-2xl grid grid-cols-5 gap-2 items-start" style={cardStyle}>
        {actors.map((actor) => (
          <ActorSlot
            key={actor.tmdb_person_id}
            actor={actor}
            source="friend_profile"
            ring={viewerFavoriteIds.has(actor.tmdb_person_id)}
          />
        ))}
      </div>
      {sharedLine && (
        <p className="text-xs mt-2 px-1 font-medium" style={{ color: "#ff5757" }}>{sharedLine}</p>
      )}
    </div>
  );
}
