import { Suspense } from "react";
import { StoreProvider } from "@/lib/store";
import { AppShell } from "@/components/AppShell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-ink-3">Opening the boardroom…</div>}>
      <StoreProvider>
        <AppShell>{children}</AppShell>
      </StoreProvider>
    </Suspense>
  );
}
