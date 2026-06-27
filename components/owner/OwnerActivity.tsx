"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

/** Audit log + failed-notification retry (page 4.6, NFR-5 / FR-19). */
export function OwnerActivity({ token }: { token: string }) {
  const audit = useQuery(api.owner.auditEntries, { token });
  const failed = useQuery(api.owner.failedNotifications, { token });
  const retry = useMutation(api.owner.retryNotification);

  return (
    <div className="mt-[var(--spacing-lg)] space-y-[var(--spacing-2xl)]">
      <section>
        <h2 className="text-[length:var(--text-lg)] font-semibold">Failed notifications</h2>
        {failed === undefined ? (
          <p className="mt-[var(--spacing-sm)] text-[color:var(--tg-hint)]">Loading…</p>
        ) : failed.length === 0 ? (
          <p className="mt-[var(--spacing-sm)] text-[length:var(--text-sm)] text-[color:var(--tg-hint)]">
            None — all messages delivered.
          </p>
        ) : (
          <ul className="mt-[var(--spacing-sm)] space-y-[var(--spacing-sm)]">
            {failed.map((n) => (
              <li key={n._id} className="flex items-center justify-between gap-[var(--spacing-sm)]">
                <span className="text-[length:var(--text-sm)]">{n.body}</span>
                <button
                  onClick={() => retry({ token, notificationId: n._id as Id<"notifications"> })}
                  className="shrink-0 rounded-[var(--radius-md)] bg-[color:var(--tg-secondary-bg)] px-[var(--spacing-sm)] py-[var(--spacing-3xs)] text-[length:var(--text-sm)]"
                >
                  Retry
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-[length:var(--text-lg)] font-semibold">Audit log</h2>
        {audit === undefined ? (
          <p className="mt-[var(--spacing-sm)] text-[color:var(--tg-hint)]">Loading…</p>
        ) : (
          <ul className="mt-[var(--spacing-sm)] space-y-[var(--spacing-2xs)] text-[length:var(--text-sm)]">
            {audit.map((a, i) => (
              <li key={i} className="flex justify-between">
                <span>
                  <span className="font-medium">{a.action}</span>{" "}
                  <span className="text-[color:var(--tg-hint)]">{a.entity}</span>
                </span>
                <span className="text-[length:var(--text-2xs)] text-[color:var(--tg-hint)]">{a.actor}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
