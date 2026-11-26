"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore, uid } from "@/lib/store";
import { INDUSTRIES, PLANS, STAGES, suggestStage, type Business, type StageId } from "@/lib/domain";
import { AvatarStack, Logo, boardFor } from "@/components/ui";

const num = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;

export default function Onboarding() {
  const { state, update } = useStore();
  const router = useRouter();
  const plan = PLANS[state.plan];
  const [f, setF] = useState({
    name: "",
    industry: INDUSTRIES[0],
    capital: "",
    teamSize: "",
    users: "",
    payingCustomers: "",
    notes: "",
  });
  const fit = suggestStage({ capital: num(f.capital), teamSize: num(f.teamSize), users: num(f.users), payingCustomers: num(f.payingCustomers) });
  const [stage, setStage] = useState<StageId | null>(null);
  const chosen = stage ?? fit;
  const mismatch = stage !== null && stage !== fit;
  const first = state.businesses.length === 0;

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = () => {
    const b: Business = {
      id: uid(),
      name: f.name.trim(),
      industry: f.industry,
      stage: chosen,
      capital: num(f.capital),
      teamSize: num(f.teamSize) || 1,
      users: num(f.users),
      payingCustomers: num(f.payingCustomers),
      notes: f.notes.trim() || undefined,
      createdAt: Date.now(),
    };
    update((s) => ({ ...s, businesses: [...s.businesses, b], activeBusinessId: b.id }));
    router.push("/board");
  };

  const fmt = (s: string) => (num(s) ? num(s).toLocaleString("en-IN") : "");

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-10">
        {first && <Logo href="#" />}
        <p className="mt-8 text-sm text-ink-3">
          {first ? "Step 2 of 2" : "New business"} · {plan.name} plan
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Tell the board about your business</h1>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <Field label="Business name">
            <input className="input" value={f.name} onChange={set("name")} placeholder="Kulhad Co." autoFocus />
          </Field>
          <Field label="Industry">
            <select className="input" value={f.industry} onChange={set("industry")}>
              {INDUSTRIES.map((i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </Field>
          <Field label="Capital raised (₹)">
            <input className="input" inputMode="numeric" value={fmt(f.capital)} onChange={set("capital")} placeholder="18,00,000" />
          </Field>
          <Field label="Team size">
            <input className="input" inputMode="numeric" value={fmt(f.teamSize)} onChange={set("teamSize")} placeholder="6" />
          </Field>
          <Field label="Users">
            <input className="input" inputMode="numeric" value={fmt(f.users)} onChange={set("users")} placeholder="2,400" />
          </Field>
          <Field label="Paying customers">
            <input className="input" inputMode="numeric" value={fmt(f.payingCustomers)} onChange={set("payingCustomers")} placeholder="0" />
          </Field>
          <div className="md:col-span-3">
            <Field label="Anything the board should know? (optional)">
              <textarea
                className="input min-h-[72px]"
                value={f.notes}
                onChange={set("notes")}
                placeholder="e.g. Kulhad chai D2C brand in Pune. Price ₹999 per 12-cup box, cost per order around ₹420, burn ₹2.5L a month."
              />
            </Field>
          </div>
        </div>

        <div className="mt-10 flex items-center justify-between">
          <h2 className="text-xl font-semibold">Choose your stage</h2>
          <span className="pill bg-amber-500/15 text-amber-300">Your numbers fit Stage {fit}</span>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          {([1, 2, 3, 4] as StageId[]).map((id) => {
            const s = STAGES[id];
            const locked = id > plan.maxStage;
            const active = chosen === id;
            return (
              <button
                key={id}
                disabled={locked}
                onClick={() => setStage(id)}
                className={`card relative p-4 text-left transition ${
                  active ? "!border-amber shadow-[0_0_0_1px_var(--color-amber)]" : "hover:border-line-2"
                } ${locked ? "opacity-50" : ""}`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className={active ? "text-amber-400" : "text-ink-3"}>Stage {id}</span>
                  {locked ? (
                    <span className="pill bg-white/5 text-ink-3">🔒 {PLANS[s.plan].name} plan</span>
                  ) : (
                    active && <span className="grid h-5 w-5 place-items-center rounded-full bg-amber text-[11px] text-black">✓</span>
                  )}
                </div>
                <div className="mt-1 text-lg font-semibold">{s.name}</div>
                <div className="mt-1 text-xs leading-relaxed text-ink-3">
                  {s.capital} · Team {s.team}
                  <br />
                  {s.users}
                </div>
                <div className="mt-3">
                  <AvatarStack agents={boardFor(id)} size={26} />
                </div>
              </button>
            );
          })}
        </div>

        <div className={`card mt-4 flex items-center gap-3 p-3 text-sm ${mismatch ? "!border-amber/50" : ""}`}>
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber/20 text-xs font-bold text-amber-300">!</span>
          {mismatch ? (
            <span>
              Your numbers look like <b>Stage {fit}</b>, but you chose <b>Stage {chosen}</b>. Answers may not fit. You can still continue.
            </span>
          ) : (
            <span className="text-ink-2">
              If you pick a stage that doesn&apos;t match your numbers, we&apos;ll warn you but let you continue. Locked stages show which plan
              opens them.
            </span>
          )}
        </div>

        <div className="mt-8 flex items-center justify-between">
          <span className="text-sm text-ink-3">
            {plan.name} · {plan.sessions} sessions a month · Stages 1{plan.maxStage > 1 ? ` to ${plan.maxStage}` : ""}
          </span>
          <button disabled={!f.name.trim()} onClick={submit} className="btn btn-primary !px-6 !py-3">
            Open the boardroom →
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-ink-2">{label}</span>
      {children}
    </label>
  );
}
