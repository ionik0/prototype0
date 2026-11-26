"use client";

import { useState } from "react";
import { AGENTS, type AgentOutput, type ReviewItem, type Verdict } from "@/lib/domain";
import type { Turn } from "@/lib/store";
import { Avatar, VerdictBadge } from "@/components/ui";

export function TurnView({
  turn,
  live,
  onAsk,
  onAddDecision,
  decided,
}: {
  turn: Turn;
  live: boolean;
  onAsk: (q: string) => void;
  onAddDecision: (text: string) => void;
  decided: (text: string) => boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-md bg-amber px-4 py-3 font-medium text-[#1a1204]">
          {turn.question}
          {turn.mode === "deep" && <span className="ml-2 rounded bg-black/15 px-1.5 py-0.5 text-[10px] uppercase">Deep</span>}
        </div>
      </div>

      {turn.blocked ? (
        <BlockedCard blocked={turn.blocked} onAsk={onAsk} />
      ) : (
        <>
          <SessionCard turn={turn} live={live} />
          {turn.reviews.length > 0 && <DebateCard reviews={turn.reviews} deep={turn.mode === "deep"} />}
          {turn.verdict && <VerdictCard verdict={turn.verdict} outputs={turn.outputs} onAsk={onAsk} onAddDecision={onAddDecision} decided={decided} />}
          {turn.error && (
            <div className="card !border-red-500/30 p-5">
              <span className="pill bg-white/5 text-ink-2">Could not finish</span>
              <h3 className="mt-2 font-semibold">The board couldn&apos;t complete this session.</h3>
              <p className="mt-1 text-sm text-ink-2">
                {turn.error}. Nothing was counted and your question is saved.
              </p>
              <div className="mt-3 flex gap-2">
                <button className="btn btn-primary" onClick={() => onAsk(turn.question)}>
                  Try again
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function StepIcon({ status }: { status: string }) {
  if (status === "done") return <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-500/15 text-[11px] text-emerald-300">✓</span>;
  if (status === "running") return <span className="pulse-dot grid h-5 w-5 place-items-center rounded-full bg-violet-500/20 text-[10px] text-violet-300">…</span>;
  if (status === "failed") return <span className="grid h-5 w-5 place-items-center rounded-full bg-red-500/15 text-[11px] text-red-300">×</span>;
  return <span className="h-5 w-5 rounded-full border border-dashed border-line-2" />;
}

function SessionCard({ turn, live }: { turn: Turn; live: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(!live && !!turn.verdict);
  const secs = turn.durationMs ? Math.round(turn.durationMs / 1000) : null;

  return (
    <div className="card fade-up p-5">
      <button className="flex w-full items-center justify-between" onClick={() => setCollapsed((c) => !c)}>
        <h3 className="font-semibold">Board in session</h3>
        {live ? (
          <span className="pill bg-violet-500/15 text-violet-300">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-violet-300" /> Live
          </span>
        ) : (
          <span className="text-xs text-ink-3">
            {turn.outputs.length} advisor{turn.outputs.length === 1 ? "" : "s"}
            {secs ? ` · ${secs}s` : ""} · {collapsed ? "show steps ▾" : "hide ▴"}
          </span>
        )}
      </button>

      {!collapsed && (
        <>
          <ul className="mt-4 space-y-3">
            {turn.steps.map((s) => (
              <li key={s.id} className="flex gap-3">
                <StepIcon status={s.status} />
                <div className="min-w-0">
                  <div className={`text-sm font-medium ${s.status === "running" ? "text-ink" : s.status === "done" ? "text-ink" : "text-ink-3"}`}>{s.label}</div>
                  {s.detail && <div className="text-xs text-ink-3">{s.detail}</div>}
                </div>
              </li>
            ))}
          </ul>

          {turn.outputs.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <div className="label mb-2">How each advisor saw it</div>
              <div className="space-y-1.5">
                {turn.outputs.map((o) => (
                  <AdvisorRow key={o.agent} o={o} open={open === o.agent} onToggle={() => setOpen(open === o.agent ? null : o.agent)} />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function AdvisorRow({ o, open, onToggle }: { o: AgentOutput; open: boolean; onToggle: () => void }) {
  return (
    <div className="fade-up rounded-xl border border-line bg-panel-2/60">
      <button onClick={onToggle} className="flex w-full items-center gap-3 p-3 text-left">
        <Avatar agent={o.agent} size={28} />
        <span className="flex-1 text-sm">{o.position}</span>
        <span className="text-xs text-ink-3">{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="space-y-3 px-3 pb-3 pl-14 text-sm">
          <div className="text-xs text-ink-3">Sub-question: {o.subQuestion}</div>
          <p className="leading-relaxed text-ink-2">{o.analysis}</p>
          {o.claims.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-4 text-xs text-ink-2">
              {o.claims.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          )}
          {o.calcs.length > 0 && (
            <div className="space-y-1.5">
              {o.calcs.map((c, i) => (
                <div key={i} className="rounded-lg border border-teal-500/20 bg-teal-500/5 px-3 py-2 font-mono text-[11px] text-teal-200">
                  <span className="text-teal-400">calculator · {c.tool}</span> {fmtObj(c.inputs)} → <b>{fmtObj(c.output)}</b>
                </div>
              ))}
            </div>
          )}
          <div className="text-[10px] text-ink-3">model: {o.model}</div>
        </div>
      )}
    </div>
  );
}

const fmtObj = (o: Record<string, number | string>) =>
  Object.entries(o)
    .map(([k, v]) => `${k}=${typeof v === "number" ? v.toLocaleString("en-IN") : v}`)
    .join(", ");

const OUTCOME_CLS: Record<string, string> = {
  Revised: "bg-emerald-500/15 text-emerald-300",
  Confirmed: "bg-white/5 text-ink-2",
  Held: "bg-white/5 text-ink-2",
  "Risk noted": "bg-amber-500/15 text-amber-300",
};

function DebateCard({ reviews, deep }: { reviews: ReviewItem[]; deep: boolean }) {
  return (
    <div className="card fade-up !border-violet-500/25 p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{deep ? "Challenge round" : "Round 2 · Cross-check"}</h3>
        <span className="pill bg-violet-500/15 text-violet-300">{deep ? `${reviews.length} pairs · 1 rebuttal each` : `${reviews.length} checks`}</span>
      </div>
      <div className="mt-3 divide-y divide-line">
        {reviews.map((r, i) =>
          deep ? (
            <div key={i} className="space-y-2 py-3">
              <div className="flex items-start gap-3">
                <Avatar agent="AR" size={26} />
                <p className="text-sm">
                  <span className="font-semibold text-red-300">Challenge to {r.target}:</span> {r.comment}
                </p>
              </div>
              <div className="flex items-start gap-3">
                <Avatar agent={r.target} size={26} />
                <p className="flex-1 text-sm text-ink-2">
                  <span className={`font-semibold ${r.outcome === "Revised" ? "text-emerald-300" : "text-ink"}`}>{r.outcome}:</span> {r.revision}
                </p>
              </div>
            </div>
          ) : (
            <div key={i} className="flex items-start gap-3 py-3">
              <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                <Avatar agent={r.reviewer} size={24} />
                <span className="text-[11px] text-ink-3">checks</span>
                <Avatar agent={r.target} size={24} />
              </div>
              <p className="flex-1 text-sm text-ink-2">
                {r.comment}
                {r.revision && r.outcome === "Revised" && <span className="mt-1 block text-xs text-emerald-300/90">→ {r.revision}</span>}
              </p>
              <span className={`pill ${OUTCOME_CLS[r.outcome]}`}>{r.outcome}</span>
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function BlockedCard({ blocked, onAsk }: { blocked: { reason: string; suggestion: string }; onAsk: (q: string) => void }) {
  return (
    <div className="card fade-up !border-red-500/30 p-5">
      <span className="pill bg-red-500/15 text-red-300">Blocked by safety check</span>
      <h3 className="mt-2 text-lg font-semibold">The board can&apos;t help with this request.</h3>
      <p className="mt-1 text-sm text-ink-2">{blocked.reason}</p>
      {blocked.suggestion && (
        <button className="btn btn-primary mt-4" onClick={() => onAsk(blocked.suggestion)}>
          Ask instead: {blocked.suggestion}
        </button>
      )}
      <p className="mt-3 text-xs text-ink-3">This was not counted as a session.</p>
    </div>
  );
}

// ------------------- Verdict -------------------

export function speak(v: Verdict) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(`${v.headline}. ${v.summary}`);
  const voice = window.speechSynthesis.getVoices().find((x) => x.lang === "en-IN") ?? null;
  if (voice) u.voice = voice;
  u.lang = "en-IN";
  u.rate = 1.02;
  window.speechSynthesis.speak(u);
}

function VerdictCard({
  verdict: v,
  outputs,
  onAsk,
  onAddDecision,
  decided,
}: {
  verdict: Verdict;
  outputs: AgentOutput[];
  onAsk: (q: string) => void;
  onAddDecision: (t: string) => void;
  decided: (t: string) => boolean;
}) {
  const [pivots, setPivots] = useState(false);
  const notViable = v.verdict === "not_viable";
  const pct = Math.round(v.confidence * 100);
  const ring = notViable ? "#f87171" : v.confidence >= 0.75 ? "#34d399" : v.confidence >= 0.5 ? "#34d399" : "#f5a524";
  const level = v.confidence >= 0.75 ? "high" : v.confidence >= 0.5 ? "medium" : "low";
  const agentColor = (a: string) => (a in AGENTS ? AGENTS[a as keyof typeof AGENTS].color : "#f5a524");
  const agentName = (a: string) => (a === "ST" ? "Strategist" : a);

  return (
    <div className="fade-up space-y-3">
      <div className="grid gap-3 md:grid-cols-[1fr_180px]">
        <div
          className={`card p-5 ${notViable ? "!border-red-500/35 bg-gradient-to-br from-red-500/[0.06]" : "!border-emerald-500/30 bg-gradient-to-br from-emerald-500/[0.05]"} to-transparent`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <VerdictBadge v={v.verdict} />
            <span className="pill bg-white/5 text-ink-2">All checks run</span>
            <button onClick={() => speak(v)} className="btn btn-ghost ml-auto !px-3 !py-1.5 !text-xs">
              ▶ Listen
            </button>
          </div>
          <h2 className="mt-3 text-xl font-bold leading-snug">{v.headline}</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">{v.summary}</p>
        </div>
        <div className="card grid place-items-center p-4">
          <div className="relative h-24 w-24">
            <svg viewBox="0 0 36 36" className="h-24 w-24 -rotate-90">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="#232836" strokeWidth="3" />
              <circle cx="18" cy="18" r="15.5" fill="none" stroke={ring} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${pct * 0.974} 100`} />
            </svg>
            <span className="absolute inset-0 grid place-items-center text-2xl font-bold">{v.confidence.toFixed(1)}</span>
          </div>
          <div className="mt-1 text-xs text-ink-3">Board confidence · {level}</div>
        </div>
      </div>

      {notViable && v.checks.length > 0 && (
        <div className="card p-5">
          <h3 className="font-semibold">What the board checked</h3>
          <div className="mt-2 divide-y divide-line">
            {v.checks.map((c) => (
              <div key={c.name} className="flex items-center gap-3 py-2.5 text-sm">
                <span className={`pill w-11 justify-center ${c.pass ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"}`}>{c.pass ? "Pass" : "Fail"}</span>
                <span className="w-40 shrink-0 font-medium">{c.name}</span>
                <span className="text-ink-2">{c.note}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            {!!v.pivots?.length && (
              <button className="btn btn-ghost" onClick={() => setPivots((p) => !p)}>
                {pivots ? "Hide pivot ideas" : `Show pivot ideas (up to ${v.pivots.length})`}
              </button>
            )}
          </div>
          {pivots && v.pivots && (
            <div className="mt-4 space-y-2">
              {v.pivots.map((p, i) => (
                <div key={i} className="rounded-xl border border-line bg-panel-2/60 p-4">
                  <div className="flex items-center gap-2">
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-amber/20 text-xs font-bold text-amber-300">{i + 1}</span>
                    <span className="font-semibold">{p.title}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-ink-2">{p.detail}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="pill bg-violet-500/15 text-violet-300">Fixes: {p.fixes}</span>
                    <button className="btn btn-ghost !px-3 !py-1.5 !text-xs" onClick={() => onAsk(`Let's explore this pivot: ${p.title}. ${p.detail}`)}>
                      Ask the board about this
                    </button>
                  </div>
                </div>
              ))}
              <p className="text-xs text-ink-3">Pivots appear only when you ask. Maximum 3.</p>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-3">
        <MiniCard title="Why">
          {v.why.map((w, i) => (
            <li key={i}>
              <b style={{ color: agentColor(w.agent) }}>{agentName(w.agent)}</b> {w.text}
            </li>
          ))}
        </MiniCard>
        <MiniCard title="Assumptions">
          {v.assumptions.map((a, i) => (
            <li key={i}>
              {a.text}{" "}
              <span className={`pill !py-0 ${a.status === "confirmed" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{a.status}</span>
            </li>
          ))}
        </MiniCard>
        <MiniCard title="Risks">
          {v.risks.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </MiniCard>
      </div>

      {v.disagreement && (
        <div className="card flex items-start gap-3 !border-amber/30 bg-amber/[0.04] p-4">
          <span className="flex -space-x-1.5">
            {outputs.slice(0, 2).map((o) => (
              <Avatar key={o.agent} agent={o.agent} size={26} ring />
            ))}
          </span>
          <p className="text-sm text-ink-2">
            <b className="text-amber-300">Where the board disagreed:</b> {v.disagreement}
          </p>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-[1.4fr_1fr]">
        {!notViable && v.actionPlan.length > 0 && (
          <div className="card p-5">
            <h3 className="font-semibold">Action plan</h3>
            <div className="mt-2 divide-y divide-line">
              {v.actionPlan.map((a, i) => (
                <div key={i} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span>{a}</span>
                  {decided(a) ? (
                    <span className="pill bg-emerald-500/15 text-emerald-300">Added ✓</span>
                  ) : (
                    <button className="btn btn-ghost shrink-0 !px-3 !py-1.5 !text-xs" onClick={() => onAddDecision(a)}>
                      I&apos;ll do this
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="card p-5">
          <h3 className="font-semibold">Sources</h3>
          <ul className="mt-2 space-y-1 text-sm text-ink-2">
            {v.sources.length ? v.sources.map((s, i) => <li key={i}>{s}</li>) : <li className="text-ink-3">Profile and advisor analysis only.</li>}
          </ul>
          <p className="mt-3 text-xs text-ink-3">Decision support, not professional advice.</p>
        </div>
      </div>
    </div>
  );
}

function MiniCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card p-4">
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-ink-2">{children}</ul>
    </div>
  );
}
