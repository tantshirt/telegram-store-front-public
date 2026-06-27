/**
 * Buyer-facing order status presentation — one source of truth for the pill label,
 * tone, and dot used across My Orders and the order detail. Covers every status the
 * order FSM can reach, including the TON edge states (underpaid, expired).
 */
export type OrderStatus =
  | "pending_payment"
  | "underpaid"
  | "paid"
  | "processing"
  | "shipped"
  | "completed"
  | "cancelled"
  | "expired"
  | "refunded";

type Tone = "wait" | "go" | "ship" | "done" | "warn" | "stop";

const META: Record<OrderStatus, { label: string; tone: Tone; emoji: string }> = {
  pending_payment: { label: "Awaiting payment", tone: "wait", emoji: "⏳" },
  underpaid: { label: "Underpaid", tone: "warn", emoji: "⚠️" },
  paid: { label: "Paid", tone: "go", emoji: "✅" },
  processing: { label: "Preparing", tone: "go", emoji: "📦" },
  shipped: { label: "Shipped", tone: "ship", emoji: "🚚" },
  completed: { label: "Delivered", tone: "done", emoji: "📬" },
  cancelled: { label: "Cancelled", tone: "stop", emoji: "✖️" },
  expired: { label: "Expired", tone: "stop", emoji: "⌛" },
  refunded: { label: "Refunded", tone: "stop", emoji: "↩️" },
};

const TONE_COLOR: Record<Tone, string> = {
  wait: "var(--warning)",
  go: "var(--success)",
  ship: "var(--accent)",
  done: "var(--success)",
  warn: "var(--warning)",
  stop: "var(--faint)",
};

export function orderStatusMeta(status: string): { label: string; color: string; emoji: string } {
  const m = META[status as OrderStatus] ?? { label: status, tone: "wait" as Tone, emoji: "•" };
  return { label: m.label, color: TONE_COLOR[m.tone], emoji: m.emoji };
}
