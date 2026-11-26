"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { UserButton, useUser } from "@clerk/nextjs";
import { useStore } from "@/lib/store";
import { PLANS } from "@/lib/domain";
import { Logo, StagePill } from "./ui";
import { ConsentGate } from "./ConsentGate";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { ready, state, activeBusiness } = useStore();
  const pathname = usePathname();
  const router = useRouter();

  const needsOnboarding = ready && state.consent && state.businesses.length === 0 && pathname !== "/onboarding";
  useEffect(() => {
    if (needsOnboarding) router.replace("/onboarding");
  }, [needsOnboarding, router]);

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center text-ink-3">
        <span className="pulse-dot">Opening the boardroom…</span>
      </div>
    );
  }
  if (!state.consent) return <ConsentGate />;

  if (!activeBusiness && pathname !== "/onboarding") {
    return <div className="grid min-h-screen place-items-center text-ink-3">Setting up your business…</div>;
  }
  const bare = pathname === "/onboarding" && state.businesses.length === 0;
  if (bare || !activeBusiness) {
    return <main className="app-glow min-h-screen">{children}</main>;
  }

  return (
    <div className="app-glow flex h-screen overflow-hidden">
      <Suspense>
        <Sidebar />
      </Suspense>
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</main>
    </div>
  );
}

function Sidebar() {
  const { state, update, activeBusiness } = useStore();
  const { user } = useUser();
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const plan = PLANS[state.plan];
  const b = activeBusiness!;
  const chats = state.chats.filter((c) => c.businessId === b.id).sort((x, y) => y.updatedAt - x.updatedAt);
  const activeChat = params.get("chat");
  const pct = Math.min(100, (state.usage.sessions / plan.sessions) * 100);

  const nav = [
    { href: "/dashboard", label: "Dashboard", icon: "▦" },
    { href: "/board", label: "New board session", icon: "＋" },
    { href: "/memory", label: "Business memory", icon: "◎" },
  ];

  return (
    <aside className="flex w-[264px] shrink-0 flex-col border-r border-line bg-[#0d1016]/80 p-4">
      <div className="px-1 pb-4">
        <Logo href="/dashboard" label="Boardroom" />
      </div>

      {/* Business switcher */}
      <div className="relative">
        <button onClick={() => setOpen((o) => !o)} className="card w-full p-3 text-left transition hover:border-line-2">
          <div className="flex items-center justify-between text-xs text-ink-3">
            Business <span>{open ? "▴" : "▾"}</span>
          </div>
          <div className="mt-0.5 truncate font-semibold">{b.name}</div>
          <div className="mt-1.5">
            <StagePill stage={b.stage} />
          </div>
        </button>
        {open && (
          <div className="card absolute inset-x-0 top-full z-20 mt-2 p-1.5 shadow-2xl">
            {state.businesses.map((x) => (
              <button
                key={x.id}
                onClick={() => {
                  update((s) => ({ ...s, activeBusinessId: x.id }));
                  setOpen(false);
                  router.push("/dashboard");
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-panel-2 ${x.id === b.id ? "bg-panel-2" : ""}`}
              >
                <span className="truncate">{x.name}</span>
                <span className="pill bg-white/5 text-ink-2">Stage {x.stage}</span>
              </button>
            ))}
            <Link
              href="/onboarding"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-2.5 py-2 text-sm font-medium text-amber-400 hover:bg-panel-2"
            >
              + Add business
            </Link>
          </div>
        )}
      </div>

      <nav className="mt-4 space-y-0.5">
        {nav.map((n) => {
          const active = n.href === "/board" ? pathname === "/board" && !activeChat : pathname === n.href;
          return (
            <Link
              key={n.href}
              href={n.href}
              className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition ${
                active ? "bg-panel-2 text-ink" : "text-ink-2 hover:bg-panel hover:text-ink"
              }`}
            >
              <span className="w-4 text-center text-ink-3">{n.icon}</span>
              {n.label}
            </Link>
          );
        })}
      </nav>

      <div className="label mt-5 px-2.5">Chats</div>
      <div className="scroll-thin mt-1.5 flex-1 space-y-0.5 overflow-y-auto">
        {chats.length === 0 && <p className="px-2.5 py-1 text-xs text-ink-3">No sessions yet.</p>}
        {chats.map((c) => (
          <Link
            key={c.id}
            href={`/board?chat=${c.id}`}
            className={`block truncate rounded-lg px-2.5 py-2 text-sm transition ${
              activeChat === c.id ? "bg-panel-2 text-ink" : "text-ink-2 hover:bg-panel hover:text-ink"
            }`}
          >
            {c.title}
            {c.stage !== b.stage && <span className="ml-1 text-[10px] text-ink-3">(Stage {c.stage}, read-only)</span>}
          </Link>
        ))}
      </div>

      <div className="card mt-3 p-3">
        <div className="flex justify-between text-xs text-ink-3">
          <span>Sessions this month</span>
          <span>{plan.name}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
          <div className={`h-full rounded-full ${pct >= 100 ? "bg-bad" : "bg-amber"}`} style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-1.5 text-xs text-ink-2">
          {state.usage.sessions} of {plan.sessions}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2.5 px-1">
        <UserButton />
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{user?.firstName ?? user?.username ?? "Founder"}</div>
          <div className="truncate text-xs text-ink-3">{user?.primaryEmailAddress?.emailAddress}</div>
        </div>
      </div>
    </aside>
  );
}
