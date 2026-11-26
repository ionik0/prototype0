"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { uid, useStore } from "@/lib/store";
import { PLANS, STAGES, suggestStage, type StageId } from "@/lib/domain";
import { AvatarStack, VerdictBadge, boardFor, formatINR } from "@/components/ui";

export default function Memory() {
  const { state, update, activeBusiness } = useStore();
  const router = useRouter();
  const b = activeBusiness!;
  const facts = state.facts.filter((f) => f.businessId === b.id);
  const pending = facts.filter((f) => !f.confirmed);
  const confirmed = facts.filter((f) => f.confirmed);
  const chats = state.chats.filter((c) => c.businessId === b.id);
  const decisions = state.decisions.filter((d) => d.businessId === b.id);
  const [newFact, setNewFact] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [nextStage, setNextStage] = useState<StageId | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fit = suggestStage(b);
  const plan = PLANS[state.plan];

  const addFact = () => {
    if (!newFact.trim()) return;
    update((s) => ({ ...s, facts: [...s.facts, { id: uid(), businessId: b.id, text: newFact.trim(), source: "Added by you", confirmed: false, createdAt: Date.now() }] }));
    setNewFact("");
  };
  const setFact = (id: string, patch: Partial<{ text: string; confirmed: boolean }>) =>
    update((s) => ({ ...s, facts: s.facts.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
  const removeFact = (id: string) => update((s) => ({ ...s, facts: s.facts.filter((f) => f.id !== id) }));
  const setNum = (k: "capital" | "teamSize" | "users" | "payingCustomers", v: string) =>
    update((s) => ({ ...s, businesses: s.businesses.map((x) => (x.id === b.id ? { ...x, [k]: Number(v.replace(/[^\d]/g, "")) || 0 } : x)) }));

  const moveStage = (to: StageId) => {
    // Old chats stay where they are (readable, read-only); new chats go to the new stage's board.
    update((s) => ({ ...s, businesses: s.businesses.map((x) => (x.id === b.id ? { ...x, stage: to } : x)) }));
    setNextStage(null);
  };

  const deleteBusiness = () => {
    update((s) => {
      const businesses = s.businesses.filter((x) => x.id !== b.id);
      return {
        ...s,
        businesses,
        activeBusinessId: businesses[0]?.id ?? null,
        chats: s.chats.filter((c) => c.businessId !== b.id),
        facts: s.facts.filter((f) => f.businessId !== b.id),
        decisions: s.decisions.filter((d) => d.businessId !== b.id),
      };
    });
    router.push(state.businesses.length > 1 ? "/dashboard" : "/onboarding");
  };

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-5 px-8 py-8">
        <header>
          <p className="text-sm text-ink-3">Business memory</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">{b.name}</h1>
          <p className="mt-2 text-sm text-ink-2">New facts wait for your confirmation. Only confirmed facts are used by the board.</p>
        </header>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="card !border-amber/30 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Please confirm</h2>
              <span className="pill bg-amber-500/15 text-amber-300">{pending.length} pending</span>
            </div>
            <div className="mt-3 space-y-2">
              {pending.length === 0 && <p className="text-sm text-ink-3">Nothing waiting.</p>}
              {pending.map((f) => (
                <div key={f.id} className="rounded-xl border border-line bg-panel-2/60 p-3">
                  {editing?.id === f.id ? (
                    <input className="input" value={editing.text} onChange={(e) => setEditing({ id: f.id, text: e.target.value })} autoFocus />
                  ) : (
                    <div className="text-sm font-medium">{f.text}</div>
                  )}
                  <div className="mt-0.5 text-xs text-ink-3">{f.source}</div>
                  <div className="mt-2 flex gap-2">
                    <button
                      className="btn btn-primary !px-3 !py-1 !text-xs"
                      onClick={() => {
                        setFact(f.id, { confirmed: true, ...(editing?.id === f.id ? { text: editing.text } : {}) });
                        setEditing(null);
                      }}
                    >
                      Confirm
                    </button>
                    <button className="btn btn-ghost !px-3 !py-1 !text-xs" onClick={() => setEditing({ id: f.id, text: f.text })}>
                      Edit
                    </button>
                    <button className="btn btn-ghost !px-3 !py-1 !text-xs" onClick={() => removeFact(f.id)}>
                      Ignore
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                className="input"
                value={newFact}
                onChange={(e) => setNewFact(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addFact()}
                placeholder="Add a fact, e.g. Cost per order is ₹420"
              />
              <button className="btn btn-ghost" onClick={addFact}>
                Add
              </button>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Confirmed facts</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(
                [
                  ["Capital (₹)", "capital", b.capital],
                  ["Team", "teamSize", b.teamSize],
                  ["Users", "users", b.users],
                  ["Paying customers", "payingCustomers", b.payingCustomers],
                ] as const
              ).map(([label, k, v]) => (
                <label key={k} className="rounded-lg border border-line bg-panel-2/60 px-3 py-2">
                  <div className="text-[11px] text-ink-3">{label}</div>
                  <input
                    className="w-full bg-transparent font-semibold outline-none"
                    value={v.toLocaleString("en-IN")}
                    onChange={(e) => setNum(k, e.target.value)}
                  />
                </label>
              ))}
            </div>
            <ul className="mt-3 space-y-1.5">
              {confirmed.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>✓ {f.text}</span>
                  <button className="text-xs text-ink-3 hover:text-red-300" onClick={() => removeFact(f.id)}>
                    Remove
                  </button>
                </li>
              ))}
              {confirmed.length === 0 && <li className="text-xs text-ink-3">Capital {formatINR(b.capital)} and the numbers above are always shared with the board.</li>}
            </ul>
          </section>
        </div>

        <section id="stage" className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Stage</h2>
              <p className="mt-0.5 text-sm text-ink-2">
                Now Stage {b.stage} · {STAGES[b.stage].name}. Your numbers fit Stage {fit}.
              </p>
            </div>
            <div className="flex gap-1.5">
              {([1, 2, 3, 4] as StageId[]).map((id) => (
                <button
                  key={id}
                  disabled={id === b.stage}
                  onClick={() => setNextStage(id)}
                  className={`btn !px-3 !py-1.5 !text-xs ${id === b.stage ? "btn-primary" : "btn-ghost"} ${id === fit && id !== b.stage ? "!border-amber/60" : ""}`}
                >
                  Stage {id}
                </button>
              ))}
            </div>
          </div>
          {nextStage && (
            <div className="fade-up mt-4 rounded-xl border border-amber/40 bg-panel-2/60 p-5">
              <h3 className="text-lg font-semibold">
                Move to Stage {nextStage}, {STAGES[nextStage].name}?
              </h3>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-line p-3">
                  <div className="text-xs text-ink-3">Now</div>
                  <div className="text-sm font-semibold">Stage {b.stage} board</div>
                  <div className="mt-2">
                    <AvatarStack agents={boardFor(b.stage)} size={26} />
                  </div>
                </div>
                <div className="rounded-lg border border-amber/50 p-3">
                  <div className="text-xs text-amber-400">After</div>
                  <div className="text-sm font-semibold">Stage {nextStage} board</div>
                  <div className="mt-2">
                    <AvatarStack agents={boardFor(nextStage)} size={26} />
                  </div>
                </div>
              </div>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-2">
                <li>New chats start with the Stage {nextStage} board ({STAGES[nextStage].debate.toLowerCase()}).</li>
                <li>Your Stage {b.stage} chats stay readable.</li>
                <li>Your memory and decisions move with you. Nothing is lost.</li>
              </ul>
              {nextStage > plan.maxStage && (
                <p className="mt-3 rounded-lg border border-amber/30 p-3 text-sm">
                  Stage {nextStage} needs the <b>{PLANS[STAGES[nextStage].plan].name}</b> plan. You&apos;re on {plan.name}; switch plans on the dashboard (simulated).
                </p>
              )}
              <div className="mt-4 flex gap-2">
                <button className="btn btn-primary" onClick={() => moveStage(nextStage)}>
                  Move to Stage {nextStage}
                </button>
                <button className="btn btn-ghost" onClick={() => setNextStage(null)}>
                  Keep Stage {b.stage}
                </button>
              </div>
            </div>
          )}
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="card p-5">
            <h2 className="font-semibold">Decisions</h2>
            <div className="mt-2 divide-y divide-line">
              {decisions.length === 0 && <p className="py-2 text-sm text-ink-3">None yet.</p>}
              {decisions.map((d) => (
                <div key={d.id} className="flex items-center gap-2 py-2.5 text-sm">
                  <span className={`flex-1 ${d.status !== "open" ? "text-ink-3 line-through" : ""}`}>{d.text}</span>
                  <select
                    className="rounded-md border border-line-2 bg-panel-2 px-2 py-1 text-xs"
                    value={d.status}
                    onChange={(e) =>
                      update((s) => ({ ...s, decisions: s.decisions.map((x) => (x.id === d.id ? { ...x, status: e.target.value as typeof d.status } : x)) }))
                    }
                  >
                    <option value="open">Open</option>
                    <option value="done">Done</option>
                    <option value="dropped">Dropped</option>
                  </select>
                </div>
              ))}
            </div>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Past sessions</h2>
            <div className="mt-2 divide-y divide-line">
              {chats.length === 0 && <p className="py-2 text-sm text-ink-3">None yet.</p>}
              {chats.map((c) => {
                const v = [...c.turns].reverse().find((t) => t.verdict)?.verdict;
                return (
                  <Link key={c.id} href={`/board?chat=${c.id}`} className="flex items-center justify-between gap-2 py-2.5 text-sm hover:text-amber-200">
                    <span className="truncate">{c.title}</span>
                    {v && <VerdictBadge v={v.verdict} />}
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        <section className="card flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="font-semibold">Delete this business&apos;s data</h2>
            <p className="text-sm text-ink-3">All chats, facts and decisions. In production, backups clear at their next rotation.</p>
          </div>
          {confirmDelete ? (
            <div className="flex gap-2">
              <button className="btn !bg-red-500/90 text-white" onClick={deleteBusiness}>
                Yes, delete {b.name}
              </button>
              <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <button className="btn border border-red-500/40 text-red-300 hover:bg-red-500/10" onClick={() => setConfirmDelete(true)}>
              Delete data
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
