"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import ActorHeadshot from "@/components/ActorHeadshot";
import PosterImage from "@/components/PosterImage";
import { getClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/authContext";
import { useApp } from "@/lib/store";
import { fetchFavoriteActors, logActorEvent } from "@/lib/favoriteActors";
import type { ActorCredit, ActorDetail, ActorEventSource } from "@/lib/actors";
import type { MediaType } from "@/lib/types";

type Filter = "all" | "movie" | "tv";
const PAGE_SIZE = 40;

interface Connection { id: string; name: string }
interface CircleRow { user_id: string; tmdb_id: number; media_type: MediaType; status: string; rating: number | null }

const key = (mediaType: string, id: number) => `${mediaType}-${id}`;
const firstName = (s: string | null | undefined) => (s ?? "").trim().split(/\s+/)[0] || "";

function joinNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export default function ActorPage() {
  const params = useParams();
  const router = useRouter();
  const personId = Number(params.id);
  const { user, profile } = useAuth();
  const { watchlist, addToWatchlist, isInWatchlist } = useApp();

  const [actor, setActor] = useState<ActorDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [bioOpen, setBioOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [connections, setConnections] = useState<Connection[]>([]);
  const [circleRows, setCircleRows] = useState<CircleRow[] | null>(null);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [friendFans, setFriendFans] = useState<string[]>([]);
  const loggedView = useRef(false);

  // ── TMDB detail ──
  useEffect(() => {
    let cancelled = false;
    setActor(null);
    fetch(`/api/actors/${personId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: ActorDetail) => { if (!cancelled) setActor(d); })
      .catch(() => { if (!cancelled) setNotFound(true); });
    return () => { cancelled = true; };
  }, [personId]);

  // ── Page-view event ──
  // Logged once per arrival. The history entry is marked after logging, so coming
  // back to it (the "← Actor" button on a title page, or swipe-back) is not a new view.
  useEffect(() => {
    if (!user || loggedView.current) return;
    loggedView.current = true;
    const state = window.history.state ?? {};
    if (state.wiwActorViewLogged === personId) return;
    window.history.replaceState({ ...state, wiwActorViewLogged: personId }, "");
    const src = new URLSearchParams(window.location.search).get("source");
    const source: ActorEventSource | null =
      src === "own_profile" || src === "friend_profile" ? src : null;
    logActorEvent(user.id, "actor_page_viewed", personId, source);
  }, [user, personId]);

  // ── Viewer's own rank ──
  useEffect(() => {
    if (!user) return;
    fetchFavoriteActors(user.id).then((list) => {
      setMyRank(list.find((a) => a.tmdb_person_id === personId)?.position ?? null);
    });
  }, [user, personId]);

  // ── Circle data: connections, their rows for this actor's credits, and their favorites ──
  useEffect(() => {
    if (!user || !actor) return;
    let cancelled = false;
    const supabase = getClient();

    (async () => {
      const { data: fr } = await supabase
        .from("friendships")
        .select("friend:friend_id(id, username, display_name)")
        .eq("user_id", user.id)
        .eq("status", "accepted");
      const conns: Connection[] = (fr ?? [])
        .map((row) => (Array.isArray(row.friend) ? row.friend[0] : row.friend))
        .filter(Boolean)
        .map((f: { id: string; username: string | null; display_name: string | null }) => ({
          id: f.id,
          name: firstName(f.display_name) || f.username || "Friend",
        }));
      if (cancelled) return;
      setConnections(conns);
      if (conns.length === 0) { setCircleRows([]); setFriendFans([]); return; }

      const ids = conns.map((c) => c.id);
      const tmdbIds = Array.from(new Set([...actor.released, ...actor.upcoming].map((c) => c.id)));

      const [rowsRes, favRes] = await Promise.all([
        tmdbIds.length
          ? supabase
              .from("watchlist")
              .select("user_id, tmdb_id, media_type, status, rating")
              .in("user_id", ids)
              .in("tmdb_id", tmdbIds)
          : Promise.resolve({ data: [] as CircleRow[] }),
        supabase
          .from("favorite_actors")
          .select("user_id")
          .eq("tmdb_person_id", personId)
          .in("user_id", ids),
      ]);
      if (cancelled) return;
      setCircleRows((rowsRes.data ?? []) as CircleRow[]);
      const nameById = new Map(conns.map((c) => [c.id, c.name]));
      setFriendFans((favRes.data ?? []).map((r) => nameById.get(r.user_id)).filter(Boolean) as string[]);
    })();

    return () => { cancelled = true; };
  }, [user, actor, personId]);

  // ── Derived data ──
  const myByKey = useMemo(() => {
    const m = new Map<string, { status: string; rating: number | null }>();
    for (const w of watchlist) m.set(key(w.mediaType, w.tmdbId), { status: w.status, rating: w.rating ?? null });
    return m;
  }, [watchlist]);

  const circleByKey = useMemo(() => {
    const m = new Map<string, CircleRow[]>();
    for (const r of circleRows ?? []) {
      const k = key(r.media_type, r.tmdb_id);
      const arr = m.get(k);
      if (arr) arr.push(r);
      else m.set(k, [r]);
    }
    return m;
  }, [circleRows]);

  const nameById = useMemo(() => new Map(connections.map((c) => [c.id, c.name])), [connections]);

  const stats = useMemo(() => {
    if (!actor) return null;
    const releasedKeys = actor.released.map((c) => key(c.media_type, c.id));
    const youWatched = releasedKeys.filter((k) => myByKey.get(k)?.status === "watched").length;
    if (circleRows === null) return { youWatched, circleWatched: null, circleAvg: null };
    let circleWatched = 0;
    const ratings: number[] = [];
    for (const k of releasedKeys) {
      const rows = circleByKey.get(k) ?? [];
      if (rows.some((r) => r.status === "watched")) circleWatched++;
      for (const r of rows) if (r.rating != null) ratings.push(r.rating);
    }
    const circleAvg = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : "–";
    return { youWatched, circleWatched, circleAvg };
  }, [actor, myByKey, circleByKey, circleRows]);

  const relationalLine = useMemo(() => {
    const parts: string[] = [];
    const me = firstName(profile?.display_name) || profile?.username || "Your";
    if (myRank) parts.push(`${me}'s No. ${myRank}`);
    const fans = friendFans.slice(0, 2);
    if (fans.length) parts.push(`${myRank ? "also a favorite" : "A favorite"} of ${joinNames(fans)}`);
    return parts.join(" · ");
  }, [myRank, friendFans, profile]);

  const matchesFilter = (c: ActorCredit) => filter === "all" || c.media_type === filter;
  const released = actor ? actor.released.filter(matchesFilter) : [];
  const upcoming = actor ? actor.upcoming.filter(matchesFilter) : [];

  const friendsLine = (c: ActorCredit): string | null => {
    const rows = circleByKey.get(key(c.media_type, c.id)) ?? [];
    const rated = rows.filter((r) => r.rating != null).slice(0, 3);
    if (rated.length) return rated.map((r) => `${nameById.get(r.user_id) ?? "Friend"} ${r.rating}`).join(" · ");
    const queued = rows.find((r) => r.status === "to_watch" || r.status === "watching");
    if (queued) return `On ${nameById.get(queued.user_id) ?? "a friend"}'s watchlist`;
    return null;
  };

  if (notFound) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: "var(--bg)" }}>
        <p style={{ color: "var(--text-muted)" }}>Actor not found.</p>
        <button onClick={() => router.back()} style={{ color: "var(--brand)" }} className="text-sm min-h-[44px]">
          Go back
        </button>
      </div>
    );
  }

  const titleHref = (c: ActorCredit) =>
    `/title/${c.media_type}-${c.id}?from=actor&actorId=${personId}&actorName=${encodeURIComponent(actor?.name ?? "")}`;

  return (
    <div className="min-h-screen pb-10" style={{ background: "var(--bg)" }}>
      {/* ── Dark header ── */}
      <div className="px-4 pb-6" style={{ background: "#1a1a1a", paddingTop: "max(48px, env(safe-area-inset-top))" }}>
        <button
          onClick={() => router.back()}
          aria-label="Back"
          className="w-11 h-11 rounded-full flex items-center justify-center mb-3"
          style={{ background: "rgba(255,255,255,0.08)" }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path d="M11 4L6 9L11 14" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="rounded-full" style={{ boxShadow: "0 0 0 3px #ff5757" }}>
            {actor ? (
              <ActorHeadshot path={actor.profile_path} name={actor.name} size={88} />
            ) : (
              <div className="rounded-full animate-pulse" style={{ width: 88, height: 88, background: "rgba(255,255,255,0.1)" }} />
            )}
          </div>
          <h1
            className="mt-4 leading-tight"
            style={{ fontFamily: "var(--font-playfair)", fontSize: 28, color: "#ffffff", minHeight: 35 }}
          >
            {actor?.name ?? ""}
          </h1>
          {relationalLine && (
            <p className="text-xs mt-1 font-medium" style={{ color: "#ff5757" }}>{relationalLine}</p>
          )}
        </div>

        {actor && (actor.birthday || actor.place_of_birth) && (
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] mt-4" style={{ color: "#ff5757", opacity: 0.85 }}>
            {[actor.birthday && `Born ${actor.birthday}`, actor.place_of_birth].filter(Boolean).join(" · ")}
          </p>
        )}
        {actor?.biography && (
          <div className="mt-2">
            <p
              className={`text-[13px] leading-relaxed ${bioOpen ? "" : "line-clamp-2"}`}
              style={{ color: "rgba(255,255,255,0.75)" }}
            >
              {actor.biography}
            </p>
            {actor.biography.length > 110 && (
              <button
                onClick={() => setBioOpen((o) => !o)}
                className="text-xs font-semibold min-h-[44px] -mb-2"
                style={{ color: "#ff5757" }}
              >
                {bioOpen ? "Less" : "More"}
              </button>
            )}
          </div>
        )}

        {/* Stat tiles */}
        <div className="grid grid-cols-3 gap-2 mt-4">
          {[
            { label: "You watched", value: stats?.youWatched },
            { label: "Circle watched", value: stats?.circleWatched },
            { label: "Circle avg", value: stats?.circleAvg },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl py-3 flex flex-col items-center" style={{ background: "rgba(255,255,255,0.06)" }}>
              <span className="text-xl font-bold leading-none" style={{ color: "#ffffff" }}>{s.value ?? "–"}</span>
              <span className="text-[10px] mt-1 uppercase tracking-[0.06em]" style={{ color: "rgba(255,255,255,0.55)" }}>
                {s.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Filters ── */}
      <div className="flex gap-2 px-4 pt-4">
        {([["all", "All"], ["movie", "Films"], ["tv", "TV"]] as [Filter, string][]).map(([f, label]) => (
          <button
            key={f}
            onClick={() => { setFilter(f); setVisibleCount(PAGE_SIZE); }}
            className="px-4 rounded-full text-xs font-semibold min-h-[44px]"
            style={
              filter === f
                ? { background: "#ff5757", color: "#ffffff" }
                : { background: "var(--surface-2)", color: "var(--text-secondary)", border: "0.5px solid var(--border)" }
            }
          >
            {label}
          </button>
        ))}
      </div>

      {/* ── Filmography ── */}
      <div className="px-4 pt-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] mb-2 px-1" style={{ color: "var(--text-secondary)" }}>
          Filmography · most popular
        </p>
        {!actor ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-[94px] rounded-2xl animate-pulse" style={{ background: "var(--surface-2)" }} />
            ))}
          </div>
        ) : released.length === 0 ? (
          <p className="text-sm py-6 text-center" style={{ color: "var(--text-muted)" }}>Nothing here yet</p>
        ) : (
          <div className="space-y-2">
            {released.slice(0, visibleCount).map((c) => {
              const mine = myByKey.get(key(c.media_type, c.id));
              return (
                <CreditRow
                  key={key(c.media_type, c.id)}
                  credit={c}
                  href={titleHref(c)}
                  friendsLine={friendsLine(c)}
                  right={
                    mine?.status === "watched" ? (
                      <span
                        className="text-[11px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap"
                        style={{ background: "var(--surface-2)", color: "#ff5757", border: "0.5px solid var(--border)" }}
                      >
                        {mine.rating != null ? `You ${mine.rating}` : "You ✓"}
                      </span>
                    ) : (
                      <AddButton
                        added={isInWatchlist(c.id, c.media_type)}
                        onAdd={() =>
                          addToWatchlist({
                            tmdbId: c.id,
                            mediaType: c.media_type,
                            titleStr: c.title,
                            posterPath: c.poster_path,
                            status: "to_watch",
                            rating: null,
                            source: "actor_page",
                          })
                        }
                      />
                    )
                  }
                />
              );
            })}
            {released.length > visibleCount && (
              <button
                onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                className="w-full min-h-[44px] rounded-2xl text-sm font-semibold"
                style={{ color: "#ff5757", background: "var(--surface)", border: "0.5px solid var(--border)" }}
              >
                Show more ({released.length - visibleCount})
              </button>
            )}
          </div>
        )}

        {upcoming.length > 0 && (
          <>
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] mt-6 mb-2 px-1" style={{ color: "var(--text-secondary)" }}>
              Upcoming
            </p>
            <div className="space-y-2">
              {upcoming.map((c) => (
                <CreditRow key={key(c.media_type, c.id)} credit={c} href={titleHref(c)} friendsLine={friendsLine(c)} dashed />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function CreditRow({
  credit,
  href,
  friendsLine,
  right,
  dashed = false,
}: {
  credit: ActorCredit;
  href: string;
  friendsLine: string | null;
  right?: React.ReactNode;
  dashed?: boolean;
}) {
  const meta = [
    credit.media_type === "tv" ? "TV" : "Film",
    credit.year,
    credit.character
      ? credit.episode_count
        ? `${credit.character} (${credit.episode_count} ep${credit.episode_count === 1 ? "" : "s"})`
        : credit.character
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className="flex items-center gap-3 p-3 rounded-2xl"
      style={{
        background: "var(--surface)",
        border: dashed ? "1px dashed var(--text-muted)" : "0.5px solid var(--border)",
        boxShadow: dashed ? undefined : "0 2px 12px rgba(180, 100, 80, 0.06)",
      }}
    >
      <Link href={href} className="flex items-center gap-3 flex-1 min-w-0 active:opacity-70" style={{ textDecoration: "none" }}>
        <div className="relative overflow-hidden flex-shrink-0" style={{ width: 48, height: 70, borderRadius: 8, background: "var(--surface-2)" }}>
          <PosterImage path={credit.poster_path} alt={credit.title} size="w154" width={48} height={70} className="w-full h-full" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm line-clamp-1" style={{ color: "var(--text-primary)" }}>{credit.title}</p>
          <p className="text-[11px] line-clamp-1 mt-0.5" style={{ color: "var(--text-secondary)" }}>{meta}</p>
          {friendsLine && (
            <p className="text-[11px] line-clamp-1 mt-0.5 font-medium" style={{ color: "#ff5757" }}>{friendsLine}</p>
          )}
        </div>
      </Link>
      {right && <div className="flex-shrink-0">{right}</div>}
    </div>
  );
}

function AddButton({ added, onAdd }: { added: boolean; onAdd: () => void }) {
  return (
    <button
      onClick={() => { if (!added) onAdd(); }}
      aria-label={added ? "On your watchlist" : "Add to watchlist"}
      className="w-11 h-11 rounded-full flex items-center justify-center active:scale-90 transition-transform"
      style={added ? { background: "#ff5757" } : { border: "1.5px solid #ff5757" }}
    >
      {added ? (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M3.5 8.5L6.5 11.5L12.5 4.5" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M8 3V13M3 8H13" stroke="#ff5757" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
    </button>
  );
}
