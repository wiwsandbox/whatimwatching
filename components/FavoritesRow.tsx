"use client";

import Link from "next/link";
import ActorHeadshot from "@/components/ActorHeadshot";
import PosterThumb from "@/components/PosterThumb";
import { MAX_FAVORITE_ACTORS, sharedFavoritesLine } from "@/lib/favoriteActors";
import type { ActorEventSource } from "@/lib/actors";
import type { FavoriteEntry, FavoriteKind } from "@/lib/favorites";

const MAX = MAX_FAVORITE_ACTORS;
const HEADSHOT = 58;
const POSTER_W = 58;

const COPY: Record<FavoriteKind, { section: string; plural: string; noun: string }> = {
  actor: { section: "Favorite actors", plural: "actors", noun: "favorite actors" },
  movie: { section: "Favorite movies", plural: "movies", noun: "favorite movies" },
  tv: { section: "Favorite TV shows", plural: "shows", noun: "favorite shows" },
};

const cardStyle = {
  background: "var(--surface)",
  border: "0.5px solid var(--border)",
  boxShadow: "0 2px 12px rgba(180,100,80,0.06)",
};

const labelClass = "text-[10px] font-semibold uppercase tracking-[0.08em]";

function EmptySlot({ kind, plus = false, faded = false }: { kind: FavoriteKind; plus?: boolean; faded?: boolean }) {
  const isActor = kind === "actor";
  return (
    <div
      className="flex items-center justify-center flex-shrink-0"
      style={{
        width: isActor ? HEADSHOT : "100%",
        maxWidth: isActor ? undefined : POSTER_W,
        height: isActor ? HEADSHOT : undefined,
        aspectRatio: isActor ? undefined : "2 / 3",
        borderRadius: isActor ? "9999px" : 8,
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

function SkeletonSlot({ kind }: { kind: FavoriteKind }) {
  const isActor = kind === "actor";
  return (
    <div className="flex flex-col items-center gap-1.5 w-full">
      <div
        className="animate-pulse"
        style={{
          width: isActor ? HEADSHOT : "100%",
          maxWidth: isActor ? undefined : POSTER_W,
          height: isActor ? HEADSHOT : undefined,
          aspectRatio: isActor ? undefined : "2 / 3",
          borderRadius: isActor ? "9999px" : 8,
          background: "var(--surface-2)",
        }}
      />
      <div className="h-[30px]" />
    </div>
  );
}

function FilledSlot({
  kind,
  entry,
  source,
  ring,
}: {
  kind: FavoriteKind;
  entry: FavoriteEntry;
  source: ActorEventSource;
  ring: boolean;
}) {
  const href = kind === "actor" ? `/actor/${entry.id}?source=${source}` : `/title/${kind}-${entry.id}`;
  return (
    <Link
      href={href}
      className="flex flex-col items-center gap-1.5 min-w-0 w-full active:opacity-70"
      style={{ textDecoration: "none", minHeight: 44 }}
    >
      {kind === "actor" ? (
        <ActorHeadshot path={entry.image} name={entry.label} size={HEADSHOT} ring={ring} />
      ) : (
        <div className="w-full" style={{ maxWidth: POSTER_W }}>
          <PosterThumb path={entry.image} title={entry.label} width={POSTER_W} ring={ring} fluid />
        </div>
      )}
      <span
        className="text-[12px] font-semibold text-center leading-tight line-clamp-2 w-full break-words"
        style={{ color: "var(--text-primary)" }}
      >
        {entry.label}
      </span>
    </Link>
  );
}

export function OwnFavorites({
  kind,
  entries,
  onOpenSheet,
}: {
  kind: FavoriteKind;
  entries: FavoriteEntry[] | null;
  onOpenSheet: () => void;
}) {
  const copy = COPY[kind];
  const header = (
    <div className="flex items-center justify-between mb-2 px-1">
      <p className={labelClass} style={{ color: "var(--text-secondary)" }}>{copy.section}</p>
      <button onClick={onOpenSheet} className="text-xs font-semibold -my-3 px-2 min-h-[44px]" style={{ color: "#ff5757" }}>
        Edit
      </button>
    </div>
  );

  if (entries === null) {
    return (
      <div>
        {header}
        <div className="p-4 rounded-2xl grid grid-cols-5 gap-2 justify-items-center" style={cardStyle}>
          {Array.from({ length: MAX }).map((_, i) => <SkeletonSlot key={i} kind={kind} />)}
        </div>
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div>
        {header}
        <button onClick={onOpenSheet} className="w-full p-4 rounded-2xl text-left active:opacity-80" style={cardStyle}>
          <div className="grid grid-cols-5 gap-2 justify-items-center">
            {Array.from({ length: MAX }).map((_, i) => <EmptySlot key={i} kind={kind} plus={i === 0} />)}
          </div>
          <p className="text-xs text-center mt-3" style={{ color: "var(--text-secondary)" }}>
            Pick your top 5 {copy.plural}. Your friends will see them on your profile.
          </p>
        </button>
      </div>
    );
  }

  return (
    <div>
      {header}
      <div className="p-4 rounded-2xl grid grid-cols-5 gap-2 items-start justify-items-center" style={cardStyle}>
        {Array.from({ length: MAX }).map((_, i) => {
          const entry = entries[i];
          if (entry) return <FilledSlot key={entry.id} kind={kind} entry={entry} source="own_profile" ring={false} />;
          if (i === entries.length) {
            return (
              <button key="add" onClick={onOpenSheet} className="flex flex-col items-center gap-1.5 w-full active:opacity-70">
                <EmptySlot kind={kind} plus />
                <span className="text-[12px] font-semibold" style={{ color: "#ff5757" }}>Add</span>
              </button>
            );
          }
          return (
            <div key={`empty-${i}`} className="flex flex-col items-center w-full">
              <EmptySlot kind={kind} faded />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FriendFavorites({
  kind,
  entries,
  friendName,
  viewerIds,
}: {
  kind: FavoriteKind;
  entries: FavoriteEntry[] | null;
  friendName: string;
  viewerIds: Set<number>;
}) {
  const copy = COPY[kind];
  const header = (
    <p className={`${labelClass} mb-2 px-1`} style={{ color: "var(--text-secondary)" }}>
      {friendName}&rsquo;s {copy.section.replace("Favorite", "favorite")}
    </p>
  );

  if (entries === null) {
    return (
      <div className="mb-5">
        {header}
        <div className="p-4 rounded-2xl grid grid-cols-5 gap-2 justify-items-center" style={cardStyle}>
          {Array.from({ length: MAX }).map((_, i) => <SkeletonSlot key={i} kind={kind} />)}
        </div>
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="mb-5">
        {header}
        <div className="px-4 py-3.5 rounded-2xl" style={cardStyle}>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            {friendName} hasn&rsquo;t picked {copy.noun} yet.
          </p>
        </div>
      </div>
    );
  }

  const sharedLine = sharedFavoritesLine(entries.filter((e) => viewerIds.has(e.id)).map((e) => e.label));

  return (
    <div className="mb-5">
      {header}
      <div className="p-4 rounded-2xl grid grid-cols-5 gap-2 items-start justify-items-center" style={cardStyle}>
        {entries.map((entry) => (
          <FilledSlot key={entry.id} kind={kind} entry={entry} source="friend_profile" ring={viewerIds.has(entry.id)} />
        ))}
      </div>
      {sharedLine && <p className="text-xs mt-2 px-1 font-medium" style={{ color: "#ff5757" }}>{sharedLine}</p>}
    </div>
  );
}
