"use client";

import { useState, type ReactNode } from "react";

/**
 * Buyer product gallery — a hero image with a thumbnail strip (cover first, then
 * the uploaded gallery, all resolved to signed URLs by the getProduct query).
 * Single image → just the hero; no image → a tasteful placeholder.
 */
export function ProductGallery({
  images,
  alt,
  dimmed,
  badge,
}: {
  images: string[];
  alt: string;
  dimmed?: boolean;
  badge?: ReactNode;
}) {
  const [active, setActive] = useState(0);
  const current = images[active] ?? images[0] ?? null;

  return (
    <div>
      <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-[color:var(--surface-2)] shadow-[var(--shadow-soft)]">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={current}
            alt={alt}
            className={`h-full w-full object-cover transition-opacity duration-300 ${dimmed ? "opacity-50 grayscale" : ""}`}
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-[color:var(--faint)]">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" aria-hidden>
              <rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" strokeWidth="1.4" />
              <circle cx="8.5" cy="9" r="1.6" fill="currentColor" />
              <path d="M21 16l-5-5L5 21" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
        )}
        {badge && <div className="absolute right-3 top-3">{badge}</div>}
      </div>

      {images.length > 1 && (
        <div className="mt-[var(--spacing-sm)] flex gap-[var(--spacing-xs)] overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {images.map((src, i) => (
            <button
              key={src + i}
              onClick={() => setActive(i)}
              aria-label={`View image ${i + 1}`}
              aria-current={i === active}
              className={[
                "relative aspect-square h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius-md)] border-2 transition",
                i === active ? "border-[color:var(--accent)]" : "border-[color:var(--border)] opacity-70 hover:opacity-100",
              ].join(" ")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
