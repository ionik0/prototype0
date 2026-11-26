import Link from "next/link";
import { Suspense } from "react";
import { Show } from "@clerk/nextjs";
import { Avatar, Logo } from "@/components/ui";
import { STAGES, type StageId } from "@/lib/domain";

export default function Home() {
  return (
    <main className="app-glow flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <nav className="flex items-center gap-3">
          <Suspense fallback={<span className="h-9 w-40" />}>
          <Show when="signed-out">
            <Link href="/sign-in" className="btn btn-ghost">
              Sign in
            </Link>
            <Link href="/sign-up" className="btn btn-primary">
              Get started free
            </Link>
          </Show>
          <Show when="signed-in">
            <Link href="/dashboard" className="btn btn-primary">
              Open dashboard →
            </Link>
          </Show>
          </Suspense>
        </nav>
      </header>

      <section className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-6 pb-16 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="label !text-amber-400">AI advisory for Indian startups</p>
          <h1 className="mt-4 text-5xl font-extrabold leading-[1.05] tracking-tight md:text-6xl">
            Your board of advisors,
            <br />
            <span className="text-amber-400">in one conversation.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-2">
            Ask a business question. A Strategist calls the AI executives that fit your startup&apos;s stage, they analyse
            and check each other, and you get one clear verdict: a plan, or a reason to stop.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Suspense fallback={<span className="h-12" />}>
            <Show when="signed-out">
              <Link href="/sign-up" className="btn btn-primary !px-6 !py-3 !text-base">
                Meet your board
              </Link>
              <Link href="/sign-in" className="btn btn-ghost !px-6 !py-3 !text-base">
                I have an account
              </Link>
            </Show>
            <Show when="signed-in">
              <Link href="/board" className="btn btn-primary !px-6 !py-3 !text-base">
                Ask the board
              </Link>
              <Link href="/dashboard" className="btn btn-ghost !px-6 !py-3 !text-base">
                Dashboard
              </Link>
            </Show>
            </Suspense>
          </div>
          <div className="mt-10 grid max-w-xl grid-cols-4 gap-3">
            {[
              ["4", "startup stages, each with its own board"],
              ["6 + 1", "AI advisors plus the Strategist"],
              ["₹0", "monthly infra for the pilot"],
              ["IN", "client data in Indian regions"],
            ].map(([k, v]) => (
              <div key={k} className="card p-3">
                <div className="text-xl font-extrabold">{k}</div>
                <div className="mt-1 text-[11px] leading-snug text-ink-3">{v}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {([1, 2, 3, 4] as StageId[]).map((id) => {
            const s = STAGES[id];
            return (
              <div key={id} className="card flex items-center gap-4 p-4">
                <div className="w-28 shrink-0">
                  <div className="text-xs text-ink-3">Stage {id}</div>
                  <div className="font-semibold">{s.name}</div>
                </div>
                <div className="flex -space-x-1.5">
                  {(["ST", ...s.executives] as const).map((a) => (
                    <Avatar key={a} agent={a} size={30} ring />
                  ))}
                </div>
                <div className="ml-auto text-right text-xs text-ink-3">{s.debate}</div>
              </div>
            );
          })}
          <p className="pt-2 text-xs text-ink-3">Decision support, not legal, tax or investment advice.</p>
        </div>
      </section>
    </main>
  );
}
