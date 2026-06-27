import { AppShell } from "@/components/AppShell";
import { MyOrders } from "@/components/MyOrders";

/** My Orders route (page 1.5) — the buyer's persistent purchase history + tracking. */
export default function OrdersPage() {
  return (
    <AppShell>
      <MyOrders />
    </AppShell>
  );
}
