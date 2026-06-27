import { AppShell } from "@/components/AppShell";
import { ProductDetail } from "@/components/ProductDetail";

/** Product detail route (page 2.2). Next 15: params is async. */
export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AppShell>
      <ProductDetail productId={id} />
    </AppShell>
  );
}
