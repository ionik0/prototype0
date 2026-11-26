"use client";

import Link from "next/link";
import { useState } from "react";
import { useUser } from "@clerk/nextjs";
import { useStore } from "@/lib/store";
import { PLANS, STAGES, suggestStage, type PlanId } from "@/lib/domain";
import { AvatarStack, StagePill, VerdictBadge, boardFor, formatINR, timeAgo } from "@/components/ui";

export default function Dashboard() {
  const { state, update, activeBusiness } = useStore();
  const { user } = useUser();
  const [now] = useState(() => Date.now());
  const b = activeBusiness!;
  const plan = PLANS[state.plan];
  const stage = STAGES[b.stage];

  const chats = state.chats.filter((c) => c.businessId === b.id).sort((x, y) => y.updatedAt - x.updatedAt);
  const verdicts = chats.flatMap((c) => c.turns.filter((t) => t.verdict).map((t) => ({ chat: c, turn: t, v: t.verdict! })));
  const viable = verdicts.filter((x) => x.v.verdict === "viable" || x.v.verdict === "viable_with_conditions").length;
  const avgConf = verdicts.length ? verdicts.reduce((n, x) => n + x.v.confidence, 0) / verdicts.length : 0;
  const decisions = state.decisions.filter((d) => d.businessId === b.id);
  const openDecisions = decisions.filter((d) => d.status === "open");
  const pending = state.facts.filter((f) => f.businessId === b.id && !f.confirmed);
  const fit = suggestStage(b);
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const sessionsPct = Math.min(100, (state.usage.sessions / plan.sessions) * 100);

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-6 px-8 py-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-ink-3">
              {greet}, {user?.firstName ?? "founder"}
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">{b.name}</h1>
            <div className="mt-2 flex items-center gap-2 text-sm text-ink-2">
              <StagePill stage={b.stage} /> <span>{b.industry}</span>
            </div>
          </div>
          <Link href="/board" className="btn btn-primary !px-5 !py-2.5">
            Ask the board →
          </Link>
        </header>

        {fit !== b.stage && (
          <div className="card flex flex-wrap items-center justify-between gap-3 !border-amber/40 bg-amber/[0.04] p-4">
            <p className="text-sm">
              <b className="text-amber-300">{fit > b.stage ? "Your business has grown." : "Stage doesn't match."}</b>{" "}
              <span className="text-ink-2">
                {b.payingCustomers.toLocaleString("en-IN")} paying customers and a team of {b.teamSize} match Stage {fit}, but you chose Stage {b.stage}.
              </span>
            </p>
            <Link href="/memory#stage" className="btn btn-primary !py-1.5 !text-xs">
              Review stage
            </Link>
          </div>
        )}

        {/* KPI row */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Kpi label="Sessions this month" value={`${state.usage.sessions} / ${plan.sessions}`}>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
              <div className={`h-full rounded-full ${sessionsPct >= 100 ? "bg-bad" : "bg-amber"}`} style={{ width: `${sessionsPct}%` }} />
            </div>
          </Kpi>
          <Kpi label="Verdicts delivered" value={String(verdicts.length)} sub={verdicts.length ? `${viable} viable · ${verdicts.length - viable} other` : "No sessions yet"} />
          <Kpi label="Avg. confidence" value={verdicts.length ? avgConf.toFixed(2) : "–"} sub="Board confidence, 0 to 1" />
          <Kpi label="Open decisions" value={String(openDecisions.length)} sub={`${decisions.length - openDecisions.length} closed`} />
          <Kpi label="Facts to confirm" value={String(pending.length)} sub={pending.length ? "Unconfirmed facts are ignored" : "All confirmed"} href="/memory" />
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          {/* Recent sessions */}
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Recent board sessions</h2>
              <Link href="/board" className="text-xs text-amber-400 hover:underline">
                + New session
              </Link>
            </div>
            {chats.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-line-2 p-8 text-center">
                <p className="text-sm text-ink-2">No sessions yet. Start with a question for your Stage {b.stage} board.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {stage.starters.slice(0, 3).map((q) => (
                    <Link key={q} href="/board" className="rounded-full border border-line-2 px-3 py-1.5 text-xs text-ink-2 hover:text-ink">
                      {q}
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-3 divide-y divide-line">
                {chats.slice(0, 8).map((c) => {
                  const last = [...c.turns].reverse().find((t) => t.verdict);
                  return (
                    <Link key={c.id} href={`/board?chat=${c.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-panel-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{c.title}</div>
                        <div className="mt-0.5 truncate text-xs text-ink-3">
                          {last?.verdict?.headline ?? "No verdict yet"} · {c.turns.length} question{c.turns.length === 1 ? "" : "s"} · {timeAgo(c.updatedAt)}
                        </div>
                      </div>
                      {last?.verdict && <VerdictBadge v={last.verdict.verdict} />}
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <div className="space-y-4">
            {/* Board */}
            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Your board</h2>
                <span className="text-xs text-ink-3">{boardFor(b.stage).length - 1} + Strategist</span>
              </div>
              <div className="mt-3">
                <AvatarStack agents={boardFor(b.stage)} size={34} />
              </div>
              <p className="mt-3 text-sm text-ink-2">Debate: {stage.debate}</p>
            </section>

            {/* Business snapshot */}
            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Business profile</h2>
                <Link href="/memory" className="text-xs text-amber-400 hover:underline">
                  Edit in memory
                </Link>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[
                  ["Capital", formatINR(b.capital)],
                  ["Team", String(b.teamSize)],
                  ["Users", b.users.toLocaleString("en-IN")],
                  ["Paying", b.payingCustomers.toLocaleString("en-IN")],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-line bg-panel-2/60 px-3 py-2">
                    <div className="text-[11px] text-ink-3">{k}</div>
                    <div className="font-semibold">{v}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_1.5fr]">
          {/* Decisions */}
          <section className="card p-5">
            <h2 className="font-semibold">Decisions to follow up</h2>
            {openDecisions.length === 0 ? (
              <p className="mt-3 text-sm text-ink-3">Tap &ldquo;I&apos;ll do this&rdquo; on a verdict&apos;s action plan to track it here.</p>
            ) : (
              <div className="mt-2 divide-y divide-line">
                {openDecisions.map((d) => {
                  const due = d.followUpAt <= now;
                  const days = Math.ceil((d.followUpAt - now) / 86400_000);
                  return (
                    <div key={d.id} className="flex items-center gap-3 py-2.5 text-sm">
                      <span className="flex-1">{d.text}</span>
                      <span className={`pill ${due ? "bg-amber-500/15 text-amber-300" : "bg-white/5 text-ink-2"}`}>{due ? "Check-in due" : `Check-in in ${days} d`}</span>
                      <button
                        className="text-xs text-ink-3 hover:text-emerald-300"
                        onClick={() => update((s) => ({ ...s, decisions: s.decisions.map((x) => (x.id === d.id ? { ...x, status: "done" } : x)) }))}
                      >
                        Done
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Plans */}
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Plans and usage</h2>
              <span className="text-xs text-ink-3">Prototype: switching is simulated, no payment</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
              {(Object.keys(PLANS) as PlanId[]).map((id) => {
                const p = PLANS[id];
                const current = id === state.plan;
                return (
                  <button
                    key={id}
                    onClick={() => update((s) => ({ ...s, plan: id }))}
                    className={`rounded-xl border p-3 text-left transition ${current ? "border-amber bg-amber/[0.06]" : "border-line hover:border-line-2"}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{p.name}</span>
                      {current && <span className="pill bg-amber/20 !px-1.5 !text-[10px] text-amber-300">Current</span>}
                    </div>
                    <div className="mt-1 text-lg font-bold">
                      ₹{p.price.toLocaleString("en-IN")}
                      <span className="text-xs font-normal text-ink-3">/mo</span>
                    </div>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-ink-3">
                      {p.perks.slice(0, 2).map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-4 text-xs text-ink-3">
              <span>
                Deep credits: {Math.max(0, plan.deep - state.usage.deep)} of {plan.deep} left
              </span>
              <span>Prices before 18% GST · a session counts only when a verdict is delivered</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub, href, children }: { label: string; value: string; sub?: string; href?: string; children?: React.ReactNode }) {
  const inner = (
    <>
      <div className="text-xs text-ink-3">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-ink-3">{sub}</div>}
      {children}
    </>
  );
  return href ? (
    <Link href={href} className="card block p-4 transition hover:border-line-2">
      {inner}
    </Link>
  ) : (
    <div className="card p-4">{inner}</div>
  );
}
