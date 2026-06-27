"use client";

import type { SelectHTMLAttributes } from "react";

/**
 * Styled native <select> — keeps the platform picker (great on mobile / Telegram)
 * while matching the .field look. Used for constrained catalog fields (currency,
 * type, status) so owners pick from plain-English options instead of typing codes.
 */
export function Select({
  options,
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  options: { value: string; label: string }[];
}) {
  return (
    <div className="relative">
      <select
        {...props}
        className={[
          "field h-11 w-full cursor-pointer appearance-none px-[var(--spacing-sm)] pr-[var(--spacing-xl)] text-[length:var(--text-md)]",
          className ?? "",
        ].join(" ")}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg
        aria-hidden
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        className="pointer-events-none absolute right-[var(--spacing-sm)] top-1/2 -translate-y-1/2 text-[color:var(--faint)]"
      >
        <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/** A two/three-option segmented control (e.g. Draft / Active). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="flex gap-1 rounded-[var(--radius-md)] border border-[color:var(--border)] bg-[color:var(--surface-2)] p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={[
            "flex-1 rounded-[var(--radius-sm)] px-[var(--spacing-sm)] py-[var(--spacing-xs)] text-[length:var(--text-sm)] font-semibold transition",
            value === o.value
              ? "bg-[color:var(--accent)] text-[color:var(--accent-ink)]"
              : "text-[color:var(--muted)] active:text-[color:var(--ink)]",
          ].join(" ")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
