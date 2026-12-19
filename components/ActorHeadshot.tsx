"use client";

import Image from "next/image";
import { useState } from "react";
import { tmdbImage } from "@/lib/tmdb";

/** Circular TMDB headshot. `ring` adds the shared-favorite coral ring. */
export default function ActorHeadshot({
  path,
  name,
  size,
  ring = false,
}: {
  path: string | null;
  name: string;
  size: number;
  ring?: boolean;
}) {
  const [error, setError] = useState(false);
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div
      className="relative rounded-full overflow-hidden flex-shrink-0 flex items-center justify-center"
      style={{
        width: size,
        height: size,
        background: "var(--surface-2)",
        boxShadow: ring ? "0 0 0 2.5px #ffffff, 0 0 0 4.5px #ff5757" : undefined,
      }}
    >
      {path && !error ? (
        <Image
          // h632 marks this as a profile image for lib/imageLoader, which picks the real size
          src={tmdbImage(path, "h632")}
          alt={name}
          width={size}
          height={size}
          sizes={`${size}px`}
          className="object-cover w-full h-full"
          onError={() => setError(true)}
        />
      ) : (
        <span className="font-semibold" style={{ fontSize: Math.max(11, size * 0.3), color: "var(--text-secondary)" }}>
          {initials}
        </span>
      )}
    </div>
  );
}
