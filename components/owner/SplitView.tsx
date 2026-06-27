"use client";

import type { ReactNode } from "react";

/**
 * Shared primitives for the owner console's desktop list+detail layouts
 * (Fulfillment, Orders). On mobile the parent hides one pane at a time; on
 * lg+ both render side by side.
 */

export function SplitList({
  loading,
  empty,
  emptyText,
  children,
}: {
  loading: boolean;
  empty?: boolean;
  emptyText: string;
  children: ReactNode;
}) {
  if (loading) {
    return (
      <ul className="flex flex-col gap-[var(--spacing-sm)]">
        {Array.from({ length: 5 }).map((_, i) => (
          <li key={i} className="skeleton h-[58px] rounded-[var(--radius-md)] border border-[color:var(--border)]" />
        ))}
      </ul>
    );
  }
  if (empty) {
    return (
      <p className="rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] px-[var(--spacing-md)] py-[var(--spacing-2xl)] text-center text-[length:var(--text-sm)] text-[color:var(--muted)]">
        {emptyText}
      </p>
    );
  }
  return <ul className="flex flex-col gap-[var(--spacing-sm)]">{children}</ul>;
}

export function DetailPlaceholder({ text }: { text: string }) {
  return (
    <div className="hidden h-full min-h-[320px] place-items-center rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] text-center lg:grid">
      <div className="text-[color:var(--faint)]">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden className="mx-auto">
          <path d="M4 6h16M4 12h10M4 18h7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <p className="mt-[var(--spacing-sm)] text-[length:var(--text-sm)]">{text}</p>
      </div>
    </div>
  );
}
