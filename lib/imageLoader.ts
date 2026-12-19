"use client";

/**
 * Global next/image loader. TMDB already serves pre-sized images from its own
 * CDN, so we pick one of its sizes instead of using Vercel Image Optimization.
 * Every other source is returned unchanged.
 */

type TmdbSize = { segment: string; width: number };

const POSTER_SIZES: TmdbSize[] = [92, 154, 185, 342, 500, 780].map((width) => ({
  segment: `w${width}`,
  width,
}));

// h632 is named by height; a 2:3 headshot at that height is about 421px wide.
const PROFILE_SIZES: TmdbSize[] = [
  { segment: "w45", width: 45 },
  { segment: "w185", width: 185 },
  { segment: "h632", width: 421 },
];

const TMDB_URL = /^(https:\/\/image\.tmdb\.org\/t\/p\/)(original|[wh]\d+)(\/.+)$/;

export default function imageLoader({ src, width }: { src: string; width: number; quality?: number }): string {
  const match = TMDB_URL.exec(src);
  if (!match) return src;

  const [, base, current, file] = match;
  // w185 exists in both sets, so headshots are marked by a profile-only size
  // (ActorHeadshot passes h632).
  const sizes = current === "h632" || current === "w45" ? PROFILE_SIZES : POSTER_SIZES;
  const best = sizes.find((s) => s.width >= width) ?? sizes[sizes.length - 1];
  return `${base}${best.segment}${file}`;
}
