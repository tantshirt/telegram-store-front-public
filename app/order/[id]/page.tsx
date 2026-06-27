import { AppShell } from "@/components/AppShell";
import { OrderConfirmation } from "@/components/OrderConfirmation";

/** Order confirmation route (pages 1.4 / 2.4). Next 15: params is async. */
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AppShell>
      <OrderConfirmation orderId={id} />
    </AppShell>
  );
}
