"use client";

import Image from "next/image";
import { useState } from "react";
import { tmdbImage } from "@/lib/tmdb";

/** Small 2:3 TMDB poster. `ring` adds the shared-favorite coral outline. */
export default function PosterThumb({
  path,
  title,
  width,
  ring = false,
  fluid = false,
}: {
  path: string | null;
  title: string;
  width: number;
  ring?: boolean;
  /** Fill the parent's width (keeping 2:3) instead of using a fixed width. */
  fluid?: boolean;
}) {
  const [error, setError] = useState(false);
  const height = Math.round(width * 1.5);
  return (
    <div
      className="relative overflow-hidden flex-shrink-0 flex items-center justify-center"
      style={{
        width: fluid ? "100%" : width,
        aspectRatio: "2 / 3",
        borderRadius: 8,
        background: "var(--surface-2)",
        boxShadow: ring ? "0 0 0 2.5px #ffffff, 0 0 0 4.5px #ff5757" : undefined,
      }}
    >
      {path && !error ? (
        <Image
          src={tmdbImage(path, "w154")}
          alt={title}
          width={width}
          height={height}
          sizes={`${width}px`}
          className="object-cover w-full h-full"
          onError={() => setError(true)}
        />
      ) : (
        <span className="text-[9px] font-semibold text-center px-1 leading-tight line-clamp-3" style={{ color: "var(--text-secondary)" }}>
          {title}
        </span>
      )}
    </div>
  );
}
