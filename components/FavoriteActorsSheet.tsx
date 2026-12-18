"use client";

import { useEffect, useRef, useState } from "react";
import ActorHeadshot from "@/components/ActorHeadshot";
import { useApp } from "@/lib/store";
import {
  MAX_FAVORITE_ACTORS,
  addFavoriteActor,
  removeFavoriteActor,
  reorderFavoriteActors,
} from "@/lib/favoriteActors";
import type { ActorSearchResult, FavoriteActor } from "@/lib/actors";

const ROW_H = 60;

export default function FavoriteActorsSheet({
  isOpen,
  onClose,
  userId,
  actors,
  onChange,
}: {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  actors: FavoriteActor[];
  onChange: (actors: FavoriteActor[]) => void;
}) {
  const { showToast } = useApp();
  const [visible, setVisible] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ActorSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);

  // Drag state
  const [drag, setDrag] = useState<{ from: number; dy: number } | null>(null);
  const startY = useRef(0);

  const full = actors.length >= MAX_FAVORITE_ACTORS;
  const pickedIds = new Set(actors.map((a) => a.tmdb_person_id));

  useEffect(() => {
    if (isOpen) requestAnimationFrame(() => setVisible(true));
    else setVisible(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      const t = setTimeout(() => { setQuery(""); setResults([]); }, 300);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  // Debounced search
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || full) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/actors/search?query=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const json = await res.json();
        setResults(json.results ?? []);
      } catch {
        /* aborted or failed */
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [query, full]);

  const handleAdd = async (actor: ActorSearchResult) => {
    if (busy || full || pickedIds.has(actor.id)) return;
    setBusy(true);
    const prev = actors;
    const next: FavoriteActor[] = [
      ...actors,
      { tmdb_person_id: actor.id, name: actor.name, profile_path: actor.profile_path, position: actors.length + 1 },
    ];
    onChange(next);
    const { error } = await addFavoriteActor(userId, actor, actors.length + 1);
    if (error) {
      onChange(prev);
      showToast(error.includes("limit") ? "You already have 5 favorites" : "Could not add actor");
    }
    setBusy(false);
  };

  const handleRemove = async (personId: number) => {
    if (busy) return;
    setBusy(true);
    const prev = actors;
    onChange(actors.filter((a) => a.tmdb_person_id !== personId).map((a, i) => ({ ...a, position: i + 1 })));
    const { error } = await removeFavoriteActor(userId, personId);
    if (error) {
      onChange(prev);
      showToast("Could not remove actor");
    }
    setBusy(false);
  };

  // ── Drag to reorder ──
  const targetIndex = (from: number, dy: number) =>
    Math.max(0, Math.min(actors.length - 1, from + Math.round(dy / ROW_H)));

  const onHandleDown = (e: React.PointerEvent, index: number) => {
    if (busy) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    startY.current = e.clientY;
    setDrag({ from: index, dy: 0 });
  };

  const onHandleMove = (e: React.PointerEvent) => {
    if (!drag) return;
    setDrag({ from: drag.from, dy: e.clientY - startY.current });
  };

  const onHandleUp = async () => {
    if (!drag) return;
    const { from, dy } = drag;
    setDrag(null);
    const to = targetIndex(from, dy);
    if (to === from) return;
    const prev = actors;
    const order = [...actors];
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved);
    onChange(order.map((a, i) => ({ ...a, position: i + 1 })));
    setBusy(true);
    const { error } = await reorderFavoriteActors(userId, order.map((a) => a.tmdb_person_id), {
      personId: moved.tmdb_person_id,
      fromPosition: from + 1,
      toPosition: to + 1,
    });
    if (error) {
      onChange(prev);
      showToast("Could not save order");
    }
    setBusy(false);
  };

  const rowOffset = (i: number) => {
    if (!drag) return 0;
    if (i === drag.from) return drag.dy;
    const to = targetIndex(drag.from, drag.dy);
    if (drag.from < to && i > drag.from && i <= to) return -ROW_H;
    if (drag.from > to && i < drag.from && i >= to) return ROW_H;
    return 0;
  };

  if (!isOpen && !visible) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-[80] transition-opacity duration-300"
        style={{ background: "rgba(0,0,0,0.4)", opacity: visible ? 1 : 0 }}
        onClick={onClose}
      />
      <div
        className="fixed z-[90] w-full max-w-[390px] rounded-t-3xl transition-transform duration-300 flex flex-col"
        style={{
          bottom: 0,
          left: "50%",
          maxHeight: "88vh",
          background: "#ffffff",
          transform: `translateX(-50%) translateY(${visible ? "0%" : "100%"})`,
          paddingBottom: "max(24px, env(safe-area-inset-bottom))",
          boxShadow: "0 -4px 32px rgba(0,0,0,0.12)",
        }}
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full" style={{ background: "#eeeeee" }} />
        </div>

        {/* Title row */}
        <div className="flex items-center justify-between px-5">
          <h2 className="text-xl font-bold" style={{ color: "#1a1a1a" }}>Favorite actors</h2>
          <button onClick={onClose} className="text-sm font-semibold min-h-[44px] min-w-[44px] -mr-2 px-2" style={{ color: "#ff5757" }}>
            Done
          </button>
        </div>

        {/* Slots summary */}
        <div className="flex items-center gap-2 px-5 pb-4 pt-1">
          {Array.from({ length: MAX_FAVORITE_ACTORS }).map((_, i) => {
            const a = actors[i];
            return a ? (
              <ActorHeadshot key={a.tmdb_person_id} path={a.profile_path} name={a.name} size={36} />
            ) : (
              <div key={`e-${i}`} className="rounded-full flex-shrink-0" style={{ width: 36, height: 36, border: "1.5px dashed var(--text-muted)" }} />
            );
          })}
          <span className="text-xs font-semibold ml-1" style={{ color: "var(--text-secondary)" }}>
            {actors.length} of {MAX_FAVORITE_ACTORS}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-5" style={{ overscrollBehavior: "contain" }}>
          {full && (
            <div className="rounded-2xl px-4 py-3 mb-3 text-xs font-medium" style={{ background: "var(--surface)", border: "0.5px solid var(--border)", color: "var(--text-secondary)" }}>
              Your list is full. Remove someone to add a new favorite.
            </div>
          )}

          {/* Search */}
          <input
            type="search"
            value={full ? "" : query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={full}
            placeholder={full ? "Search is off until you remove one" : "Search actors"}
            className="w-full rounded-2xl px-4 text-sm outline-none"
            style={{
              height: 44,
              background: "var(--surface-2)",
              border: "0.5px solid var(--border)",
              color: "var(--text-primary)",
              opacity: full ? 0.6 : 1,
            }}
          />

          {!full && query.trim().length >= 2 && (
            <div className="mt-2">
              {searching && results.length === 0 ? (
                <p className="text-xs py-3" style={{ color: "var(--text-muted)" }}>Searching…</p>
              ) : results.length === 0 ? (
                <p className="text-xs py-3" style={{ color: "var(--text-muted)" }}>No actors found</p>
              ) : (
                results.map((r) => {
                  const picked = pickedIds.has(r.id);
                  return (
                    <div key={r.id} className="flex items-center gap-3 py-2">
                      <ActorHeadshot path={r.profile_path} name={r.name} size={52} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>{r.name}</p>
                        {r.known_for && (
                          <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>{r.known_for}</p>
                        )}
                      </div>
                      <button
                        onClick={() => handleAdd(r)}
                        disabled={busy && !picked}
                        aria-label={picked ? `${r.name} added` : `Add ${r.name}`}
                        className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 active:scale-90 transition-transform"
                        style={picked ? { background: "#ff5757" } : { border: "1.5px solid #ff5757" }}
                      >
                        {picked ? (
                          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                            <path d="M3.5 8.5L6.5 11.5L12.5 4.5" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        ) : (
                          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                            <path d="M8 3V13M3 8H13" stroke="#ff5757" strokeWidth="2" strokeLinecap="round" />
                          </svg>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
              <p className="text-[11px] leading-snug py-2" style={{ color: "var(--text-muted)" }}>
                Directors and crew are hidden. The titles under each name tell two people with the same name apart.
              </p>
            </div>
          )}

          {/* Current picks */}
          {actors.length > 0 && (
            <div className="mt-4 mb-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] mb-1" style={{ color: "var(--text-secondary)" }}>
                Your picks
              </p>
              <div className="relative" style={{ height: actors.length * ROW_H }}>
                {actors.map((a, i) => {
                  const dragging = drag?.from === i;
                  return (
                    <div
                      key={a.tmdb_person_id}
                      className="absolute left-0 right-0 flex items-center gap-2"
                      style={{
                        top: i * ROW_H,
                        height: ROW_H,
                        transform: `translateY(${rowOffset(i)}px)`,
                        transition: dragging ? "none" : "transform 180ms ease",
                        zIndex: dragging ? 2 : 1,
                        background: "#ffffff",
                        boxShadow: dragging ? "0 6px 20px rgba(0,0,0,0.12)" : undefined,
                        borderRadius: 16,
                      }}
                    >
                      <div
                        onPointerDown={(e) => onHandleDown(e, i)}
                        onPointerMove={onHandleMove}
                        onPointerUp={onHandleUp}
                        onPointerCancel={onHandleUp}
                        aria-label={`Drag to reorder ${a.name}`}
                        className="w-11 h-11 flex items-center justify-center flex-shrink-0 cursor-grab"
                        style={{ touchAction: "none" }}
                      >
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                          <path d="M3 5H13M3 8H13M3 11H13" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round" />
                        </svg>
                      </div>
                      <span className="w-4 text-sm font-bold text-center" style={{ color: "#ff5757" }}>{i + 1}</span>
                      <ActorHeadshot path={a.profile_path} name={a.name} size={44} />
                      <p className="flex-1 min-w-0 text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>{a.name}</p>
                      <button
                        onClick={() => handleRemove(a.tmdb_person_id)}
                        aria-label={`Remove ${a.name}`}
                        className="w-11 h-11 flex items-center justify-center flex-shrink-0 active:scale-90 transition-transform"
                      >
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                          <path d="M3 3L11 11M11 3L3 11" stroke="var(--text-muted)" strokeWidth="1.6" strokeLinecap="round" />
                        </svg>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
