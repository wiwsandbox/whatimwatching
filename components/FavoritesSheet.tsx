"use client";

import { useEffect, useRef, useState } from "react";
import ActorHeadshot from "@/components/ActorHeadshot";
import PosterThumb from "@/components/PosterThumb";
import { useApp } from "@/lib/store";
import { MAX_FAVORITE_ACTORS } from "@/lib/favoriteActors";
import {
  addFavorite,
  removeFavorite,
  reorderFavorites,
  searchFavorites,
  type FavoriteEntry,
  type FavoriteHit,
  type FavoriteKind,
} from "@/lib/favorites";

const MAX = MAX_FAVORITE_ACTORS;
const ROW_H = 60;

const COPY: Record<
  FavoriteKind,
  { title: string; placeholder: string; empty: string; full: string; addError: string; removeError: string }
> = {
  actor: {
    title: "Favorite actors",
    placeholder: "Search actors",
    empty: "No actors found",
    full: "Your list is full. Remove someone to add a new favorite.",
    addError: "Could not add actor",
    removeError: "Could not remove actor",
  },
  movie: {
    title: "Add a favorite movie",
    placeholder: "Search movies",
    empty: "No movies found",
    full: "Your list is full. Remove one to add a new favorite.",
    addError: "Could not add movie",
    removeError: "Could not remove movie",
  },
  tv: {
    title: "Add a favorite show",
    placeholder: "Search TV shows",
    empty: "No shows found",
    full: "Your list is full. Remove one to add a new favorite.",
    addError: "Could not add show",
    removeError: "Could not remove show",
  },
};

/** Headshot for actors, 2:3 poster for movies/TV. `size` is the circle diameter or poster height. */
function Thumb({ kind, image, label, size }: { kind: FavoriteKind; image: string | null; label: string; size: number }) {
  return kind === "actor" ? (
    <ActorHeadshot path={image} name={label} size={size} />
  ) : (
    <PosterThumb path={image} title={label} width={Math.round(size / 1.5)} />
  );
}

export default function FavoritesSheet({
  kind,
  isOpen,
  onClose,
  userId,
  entries,
  onChange,
}: {
  kind: FavoriteKind;
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  entries: FavoriteEntry[];
  onChange: (entries: FavoriteEntry[]) => void;
}) {
  const { showToast } = useApp();
  const copy = COPY[kind];
  const isActor = kind === "actor";
  const [visible, setVisible] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FavoriteHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);

  const [drag, setDrag] = useState<{ from: number; dy: number } | null>(null);
  const startY = useRef(0);

  const full = entries.length >= MAX;
  const pickedIds = new Set(entries.map((e) => e.id));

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

  // Debounced search (300ms, min 2 chars)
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
        setResults(await searchFavorites(kind, q, ctrl.signal));
      } catch {
        /* aborted or failed */
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [query, full, kind]);

  const handleAdd = async (hit: FavoriteHit) => {
    if (busy || full || pickedIds.has(hit.id)) return;
    setBusy(true);
    const prev = entries;
    onChange([...entries, { id: hit.id, label: hit.label, image: hit.image, position: entries.length + 1 }]);
    const { error } = await addFavorite(kind, userId, hit, entries.length + 1);
    if (error) {
      onChange(prev);
      showToast(error.includes("limit") ? "You already have 5 favorites" : copy.addError);
    }
    setBusy(false);
  };

  const handleRemove = async (id: number) => {
    if (busy) return;
    setBusy(true);
    const prev = entries;
    onChange(entries.filter((e) => e.id !== id).map((e, i) => ({ ...e, position: i + 1 })));
    const { error } = await removeFavorite(kind, userId, id);
    if (error) {
      onChange(prev);
      showToast(copy.removeError);
    }
    setBusy(false);
  };

  // ── Drag to reorder ──
  const targetIndex = (from: number, dy: number) =>
    Math.max(0, Math.min(entries.length - 1, from + Math.round(dy / ROW_H)));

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
    const prev = entries;
    const order = [...entries];
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved);
    onChange(order.map((e, i) => ({ ...e, position: i + 1 })));
    setBusy(true);
    const { error } = await reorderFavorites(kind, userId, order.map((e) => e.id), {
      id: moved.id,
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
          <h2 className="text-xl font-bold" style={{ color: "#1a1a1a" }}>{copy.title}</h2>
          <button onClick={onClose} className="text-sm font-semibold min-h-[44px] min-w-[44px] -mr-2 px-2" style={{ color: "#ff5757" }}>
            Done
          </button>
        </div>

        {/* Slots tray */}
        <div className="flex items-center gap-2 px-5 pb-4 pt-1">
          {Array.from({ length: MAX }).map((_, i) => {
            const e = entries[i];
            if (e) return <Thumb key={e.id} kind={kind} image={e.image} label={e.label} size={36} />;
            return (
              <div
                key={`e-${i}`}
                className="flex-shrink-0"
                style={{
                  width: isActor ? 36 : 24,
                  height: 36,
                  borderRadius: isActor ? "9999px" : 5,
                  border: "1.5px dashed var(--text-muted)",
                }}
              />
            );
          })}
          <span className="text-xs font-semibold ml-1" style={{ color: "var(--text-secondary)" }}>
            {entries.length} of {MAX}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-5" style={{ overscrollBehavior: "contain" }}>
          {full && (
            <div className="rounded-2xl px-4 py-3 mb-3 text-xs font-medium" style={{ background: "var(--surface)", border: "0.5px solid var(--border)", color: "var(--text-secondary)" }}>
              {copy.full}
            </div>
          )}

          {/* Search */}
          <input
            type="search"
            value={full ? "" : query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={full}
            placeholder={full ? "Search is off until you remove one" : copy.placeholder}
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
                <p className="text-xs py-3" style={{ color: "var(--text-muted)" }}>{copy.empty}</p>
              ) : (
                results.map((r) => {
                  const picked = pickedIds.has(r.id);
                  return (
                    <div key={r.id} className="flex items-center gap-3 py-2">
                      <Thumb kind={kind} image={r.image} label={r.label} size={isActor ? 52 : 60} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>{r.label}</p>
                        {r.subtitle && (
                          <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>{r.subtitle}</p>
                        )}
                      </div>
                      <button
                        onClick={() => handleAdd(r)}
                        disabled={busy && !picked}
                        aria-label={picked ? `${r.label} added` : `Add ${r.label}`}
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
              {isActor && (
                <p className="text-[11px] leading-snug py-2" style={{ color: "var(--text-muted)" }}>
                  Directors and crew are hidden. The titles under each name tell two people with the same name apart.
                </p>
              )}
            </div>
          )}

          {/* Current picks */}
          {entries.length > 0 && (
            <div className="mt-4 mb-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] mb-1" style={{ color: "var(--text-secondary)" }}>
                Your picks
              </p>
              <div className="relative" style={{ height: entries.length * ROW_H }}>
                {entries.map((e, i) => {
                  const dragging = drag?.from === i;
                  return (
                    <div
                      key={e.id}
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
                        onPointerDown={(ev) => onHandleDown(ev, i)}
                        onPointerMove={onHandleMove}
                        onPointerUp={onHandleUp}
                        onPointerCancel={onHandleUp}
                        aria-label={`Drag to reorder ${e.label}`}
                        className="w-11 h-11 flex items-center justify-center flex-shrink-0 cursor-grab"
                        style={{ touchAction: "none" }}
                      >
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                          <path d="M3 5H13M3 8H13M3 11H13" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round" />
                        </svg>
                      </div>
                      <span className="w-4 text-sm font-bold text-center" style={{ color: "#ff5757" }}>{i + 1}</span>
                      <Thumb kind={kind} image={e.image} label={e.label} size={44} />
                      <p className="flex-1 min-w-0 text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>{e.label}</p>
                      <button
                        onClick={() => handleRemove(e.id)}
                        aria-label={`Remove ${e.label}`}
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
