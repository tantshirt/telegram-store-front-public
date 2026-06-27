import { AppShell } from "@/components/AppShell";
import { Storefront } from "@/components/Storefront";

/** Storefront entry (pages 1.2 / 2.1) — reactive product grid from Convex. */
export default function Home() {
  return (
    <AppShell>
      <Storefront />
    </AppShell>
  );
}
