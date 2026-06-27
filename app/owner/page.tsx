import { AppShell } from "@/components/AppShell";
import { OwnerApp } from "@/components/owner/OwnerApp";

/** Owner dashboard route (gated, pages 4.1 / 5.1 / 5.2). */
export default function OwnerPage() {
  return (
    <AppShell>
      <OwnerApp />
    </AppShell>
  );
}
