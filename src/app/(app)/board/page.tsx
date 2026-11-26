"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AGENTS, PLANS, STAGES, type AgentId, type BoardEvent, type BoardMode, type BoardRequest, type Verdict } from "@/lib/domain";
import { uid, useStore, type Chat, type Turn } from "@/lib/store";
import { Avatar, AvatarStack, StagePill, boardFor } from "@/components/ui";
import { TurnView } from "@/components/board/TurnView";

type RosterStatus = { status: string; detail?: string };

export default function BoardPage() {
  return (
    <Suspense>
      <Board />
    </Suspense>
  );
}

function verdictText(v: Verdict) {
  return [
    `Verdict: ${v.verdict} (confidence ${v.confidence})`,
    v.headline,
    v.summary,
    v.actionPlan.length ? `Action plan: ${v.actionPlan.join("; ")}` : "",
    v.risks.length ? `Risks: ${v.risks.join("; ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function Board() {
  const { state, update, activeBusiness } = useStore();
  const b = activeBusiness!;
  const params = useSearchParams();
  const router = useRouter();
  const chatId = params.get("chat");
  const chat = state.chats.find((c) => c.id === chatId) ?? null;
  const plan = PLANS[state.plan];
  const stage = STAGES[b.stage];

  const [busy, setBusy] = useState(false);
  const [liveTurnId, setLiveTurnId] = useState<string | null>(null);
  const [roster, setRoster] = useState<Partial<Record<AgentId, RosterStatus>>>({});
  const [mode, setMode] = useState<BoardMode>("normal");
  const [limitHit, setLimitHit] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  const readOnly = !!chat && chat.stage !== b.stage;
  const stageLocked = b.stage > plan.maxStage;
  const turns = chat?.turns ?? [];

  const lastSteps = turns.at(-1)?.steps.length;
  const lastVerdict = turns.at(-1)?.verdict;
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns.length, liveTurnId, lastSteps, lastVerdict]);

  const patchTurn = (cid: string, tid: string, fn: (t: Turn) => Turn) =>
    update((s) => ({
      ...s,
      chats: s.chats.map((c) => (c.id === cid ? { ...c, updatedAt: Date.now(), turns: c.turns.map((t) => (t.id === tid ? fn(t) : t)) } : c)),
    }));

  async function ask(question: string) {
    question = question.trim();
    if (!question || busy) return;
    setLimitHit(null);
    if (state.usage.sessions >= plan.sessions) {
      setLimitHit(`You've used all ${plan.sessions} sessions this month on ${plan.name}. Sessions reset on the 1st.`);
      return;
    }
    const deep = b.stage === 4 && mode === "deep";
    if (deep && state.usage.deep >= plan.deep) {
      setLimitHit(`No Deep credits left this month (${plan.deep} included on ${plan.name}). Use Normal mode or buy credits.`);
      return;
    }

    // Create chat on first question (chat_id → business_id → stage_db routing in the real system)
    let cid = chat && !readOnly ? chat.id : null;
    const turn: Turn = { id: uid(), question, mode: deep ? "deep" : "normal", createdAt: Date.now(), steps: [], outputs: [], reviews: [] };
    if (!cid) {
      const c: Chat = {
        id: uid(),
        businessId: b.id,
        stage: b.stage,
        title: question.length > 42 ? question.slice(0, 40) + "…" : question,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        turns: [turn],
      };
      cid = c.id;
      update((s) => ({ ...s, chats: [c, ...s.chats] }));
      router.replace(`/board?chat=${c.id}`);
    } else {
      update((s) => ({ ...s, chats: s.chats.map((c) => (c.id === cid ? { ...c, updatedAt: Date.now(), turns: [...c.turns, turn] } : c)) }));
    }

    // Rolling window: latest 4 responses (newest in full, older as summaries)
    const prior = (chat && !readOnly ? chat.turns : []).filter((t) => t.verdict);
    const window = prior.slice(-4).map((t) => ({ q: t.question, summary: t.verdict!.summary150 }));
    const last = prior.at(-1)?.verdict;
    const facts = state.facts.filter((f) => f.businessId === b.id && f.confirmed).map((f) => f.text);
    const openDecisions = state.decisions.filter((d) => d.businessId === b.id && d.status === "open").map((d) => `Open decision: ${d.text}`);
    const body: BoardRequest = { question, business: b, mode: deep ? "deep" : "normal", window, lastVerdict: last ? verdictText(last) : undefined, facts: [...facts, ...openDecisions] };

    setBusy(true);
    setLiveTurnId(turn.id);
    setRoster(Object.fromEntries(boardFor(b.stage).map((a) => [a, { status: "waiting" }])));
    const started = Date.now();
    let gotVerdict = false;

    try {
      const res = await fetch("/api/board", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok || !res.body) throw new Error(res.status === 401 ? "Your session expired. Sign in again" : `Server error ${res.status}`);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const e = JSON.parse(line) as BoardEvent;
          if (e.type === "verdict") gotVerdict = true;
          handle(cid, turn.id, e);
        }
      }
      if (!gotVerdict) {
        patchTurn(cid, turn.id, (t) => (t.blocked || t.error ? t : { ...t, error: "The stream ended before a verdict" }));
      }
    } catch (err) {
      patchTurn(cid, turn.id, (t) => ({ ...t, error: err instanceof Error ? err.message : "Network error" }));
    } finally {
      patchTurn(cid, turn.id, (t) => ({ ...t, durationMs: Date.now() - started }));
      // A session counts only when a verdict is delivered.
      if (gotVerdict) update((s) => ({ ...s, usage: { ...s.usage, sessions: s.usage.sessions + 1, deep: s.usage.deep + (deep ? 1 : 0) } }));
      setBusy(false);
      setLiveTurnId(null);
    }
  }

  function handle(cid: string, tid: string, e: BoardEvent) {
    switch (e.type) {
      case "step":
        patchTurn(cid, tid, (t) => {
          const i = t.steps.findIndex((s) => s.id === e.id);
          const step = { id: e.id, label: e.label, status: e.status, detail: e.detail };
          return { ...t, steps: i >= 0 ? t.steps.map((s, j) => (j === i ? step : s)) : [...t.steps, step] };
        });
        break;
      case "agent":
        if (e.agent !== "AR") setRoster((r) => ({ ...r, [e.agent]: { status: e.status, detail: e.detail } }));
        break;
      case "plan":
        patchTurn(cid, tid, (t) => ({ ...t, planNote: e.note, skipped: e.skipped }));
        break;
      case "output":
        patchTurn(cid, tid, (t) => ({ ...t, outputs: [...t.outputs.filter((o) => o.agent !== e.output.agent), e.output] }));
        break;
      case "review":
        patchTurn(cid, tid, (t) => ({ ...t, reviews: [...t.reviews, e.item] }));
        break;
      case "verdict":
        patchTurn(cid, tid, (t) => ({ ...t, verdict: e.verdict }));
        break;
      case "blocked":
        patchTurn(cid, tid, (t) => ({ ...t, blocked: { reason: e.reason, suggestion: e.suggestion } }));
        break;
      case "error":
        patchTurn(cid, tid, (t) => ({ ...t, error: e.message }));
        break;
    }
  }

  const decisionsForChat = useMemo(() => new Set(state.decisions.filter((d) => d.chatId === chatId).map((d) => d.text)), [state.decisions, chatId]);
  const addDecision = (text: string) =>
    chatId &&
    update((s) => ({
      ...s,
      decisions: [
        ...s.decisions,
        { id: uid(), businessId: b.id, chatId, text, createdAt: Date.now(), followUpAt: Date.now() + 14 * 86400_000, status: "open" },
      ],
    }));

  const pendingFacts = state.facts.filter((f) => f.businessId === b.id && !f.confirmed).length;
  const confirmedFacts = state.facts.filter((f) => f.businessId === b.id && f.confirmed).length;

  return (
    <div className="flex h-full min-h-0">
      {/* Conversation */}
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line px-6 py-3.5">
          <div className="min-w-0">
            <div className="truncate font-semibold">{chat?.title ?? "New board session"}</div>
            <div className="text-xs text-ink-3">
              {b.name} · {stage.debate}
            </div>
          </div>
          <StagePill stage={chat?.stage ?? b.stage} />
        </header>

        <div className="scroll-thin flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl space-y-8 px-6 py-8">
            {turns.length === 0 && !stageLocked && <EmptyState stageId={b.stage} onAsk={ask} />}
            {stageLocked && (
              <div className="card !border-amber/40 p-6">
                <h3 className="text-lg font-semibold">Stage {b.stage} needs the {PLANS[stage.plan].name} plan</h3>
                <p className="mt-1 text-sm text-ink-2">You&apos;re on {plan.name}. Upgrade on the dashboard (simulated in this prototype) to open this board.</p>
                <Link href="/dashboard" className="btn btn-primary mt-4">
                  See plans
                </Link>
              </div>
            )}
            {turns.map((t) => (
              <TurnView
                key={t.id}
                turn={t}
                live={t.id === liveTurnId}
                onAsk={ask}
                onAddDecision={addDecision}
                decided={(x) => decisionsForChat.has(x)}
              />
            ))}
            {turns.length > 0 && !busy && (
              <div className="text-center text-xs text-ink-3">
                What the board read: profile{confirmedFacts ? ` + ${confirmedFacts} confirmed facts` : ""}
                {turns.length > 1 ? ` · last ${Math.min(4, turns.length - 1)} answers in this chat` : ""}
                {pendingFacts ? ` · ${pendingFacts} unconfirmed facts ignored` : ""}
              </div>
            )}
            <div ref={bottom} />
          </div>
        </div>

        {limitHit && (
          <div className="mx-auto mb-2 w-full max-w-3xl px-6">
            <div className="card flex items-center justify-between gap-3 !border-amber/40 p-3 text-sm">
              <span>{limitHit}</span>
              <Link href="/dashboard" className="btn btn-primary !py-1.5 !text-xs">
                See plans
              </Link>
            </div>
          </div>
        )}

        <Composer
          disabled={busy || stageLocked || readOnly}
          busy={busy}
          readOnly={readOnly}
          showMode={b.stage === 4}
          mode={mode}
          setMode={setMode}
          deepLeft={plan.deep - state.usage.deep}
          onSend={ask}
        />
      </section>

      {/* Live roster */}
      <aside className="scroll-thin hidden w-[280px] shrink-0 overflow-y-auto border-l border-line p-4 xl:block">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">{busy ? "Live board" : "Who's on your board"}</h3>
          <span className="text-xs text-ink-3">Stage {b.stage}</span>
        </div>
        <div className="mt-3 space-y-2">
          {boardFor(b.stage).map((a) => (
            <RosterCard key={a} agent={a} s={busy ? roster[a] : undefined} />
          ))}
        </div>
        {b.stage === 4 && (
          <p className="mt-4 text-xs leading-relaxed text-ink-3">Deep mode pairs every executive with an Arguer on a different model, then gives one rebuttal each.</p>
        )}
        <p className="mt-4 text-xs text-ink-3">Your board grows as your stage changes.</p>
      </aside>
    </div>
  );
}

const STATUS_CLS: Record<string, string> = {
  waiting: "bg-white/5 text-ink-3",
  running: "bg-violet-500/15 text-violet-300",
  checking: "bg-violet-500/15 text-violet-300",
  revising: "bg-amber-500/15 text-amber-300",
  done: "bg-emerald-500/15 text-emerald-300",
  skipped: "bg-white/5 text-ink-3",
};

function RosterCard({ agent, s }: { agent: AgentId; s?: RosterStatus }) {
  const a = AGENTS[agent];
  const active = s && ["running", "checking", "revising"].includes(s.status);
  return (
    <div className={`card flex items-center gap-3 p-3 transition ${active ? "!border-violet-500/40" : ""}`}>
      <Avatar agent={agent} size={34} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">{a.name}</div>
        <div className="line-clamp-2 text-xs text-ink-3">{s?.detail ?? a.role}</div>
      </div>
      {s && <span className={`pill capitalize ${STATUS_CLS[s.status] ?? ""} ${active ? "pulse-dot" : ""}`}>{s.status}</span>}
    </div>
  );
}

function EmptyState({ stageId, onAsk }: { stageId: 1 | 2 | 3 | 4; onAsk: (q: string) => void }) {
  const s = STAGES[stageId];
  return (
    <div className="flex flex-col items-center pt-16 text-center">
      <AvatarStack agents={boardFor(stageId)} size={40} />
      <h2 className="mt-5 text-2xl font-bold">Your Stage {stageId} board is ready</h2>
      <p className="mt-2 max-w-md text-sm text-ink-2">Ask about pricing, money, growth or funding. You can type or speak in English or Hinglish.</p>
      <div className="mt-6 flex max-w-xl flex-wrap justify-center gap-2">
        {s.starters.map((q) => (
          <button key={q} onClick={() => onAsk(q)} className="rounded-full border border-line-2 bg-panel px-4 py-2 text-sm text-ink-2 transition hover:border-amber/50 hover:text-ink">
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

// ------------------- Composer with voice -------------------

function Composer({
  disabled,
  busy,
  readOnly,
  showMode,
  mode,
  setMode,
  deepLeft,
  onSend,
}: {
  disabled: boolean;
  busy: boolean;
  readOnly: boolean;
  showMode: boolean;
  mode: BoardMode;
  setMode: (m: BoardMode) => void;
  deepLeft: number;
  onSend: (q: string) => void;
}) {
  const [text, setText] = useState("");
  const [rec, setRec] = useState<{ start: number } | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceErr, setVoiceErr] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const mr = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    if (!rec) return;
    const i = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(i);
  }, [rec]);

  async function startRec() {
    setVoiceErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const m = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      m.ondataavailable = (e) => chunks.push(e.data);
      m.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setTranscribing(true);
        try {
          const fd = new FormData();
          fd.append("audio", new File(chunks, "voice.webm", { type: m.mimeType || "audio/webm" }));
          const r = await fetch("/api/transcribe", { method: "POST", body: fd });
          const j = await r.json();
          if (!r.ok) throw new Error(j.error ?? "Transcription failed");
          setText((t) => (t ? t + " " : "") + j.text);
        } catch (e) {
          setVoiceErr(e instanceof Error ? e.message : "Transcription failed");
        } finally {
          setTranscribing(false);
        }
      };
      m.start();
      mr.current = m;
      setRec({ start: Date.now() });
      setNow(Date.now());
    } catch {
      setVoiceErr("Microphone permission was denied.");
    }
  }
  function stopRec() {
    mr.current?.stop();
    setRec(null);
  }

  const send = () => {
    if (!text.trim()) return;
    onSend(text);
    setText("");
  };
  const secs = rec ? Math.floor((now - rec.start) / 1000) : 0;

  return (
    <div className="border-t border-line px-6 py-4">
      <div className="mx-auto max-w-3xl">
        {readOnly && <p className="mb-2 text-center text-xs text-ink-3">This chat is from an earlier stage and is read-only. Start a new session to ask your current board.</p>}
        {showMode && (
          <div className="mb-2 flex items-center gap-2 text-xs">
            <span className="text-ink-3">How deep should the board go?</span>
            {(["normal", "deep"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`pill border ${mode === m ? (m === "deep" ? "border-violet-400 bg-violet-500/15 text-violet-200" : "border-amber bg-amber/15 text-amber-200") : "border-line-2 text-ink-2"}`}
              >
                {m === "normal" ? "Normal · cross-check" : `Deep · Arguers (${Math.max(0, deepLeft)} left)`}
              </button>
            ))}
          </div>
        )}
        {(rec || transcribing || voiceErr) && (
          <div className="mb-2 flex items-center gap-3 text-xs text-ink-2">
            {rec && (
              <>
                <span className="pulse-dot h-2 w-2 rounded-full bg-red-400" /> Recording · 0:{String(secs).padStart(2, "0")} · English or Hinglish
              </>
            )}
            {transcribing && <span className="pulse-dot">Transcribing with Whisper… you can edit before sending</span>}
            {voiceErr && <span className="text-red-300">{voiceErr}</span>}
          </div>
        )}
        <div className="flex items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (!disabled) send();
              }
            }}
            rows={1}
            placeholder={busy ? "The board is in session…" : "Ask the board, type or tap the mic (English or Hinglish)"}
            className="input scroll-thin max-h-40 min-h-[46px] flex-1 resize-none !py-3"
            disabled={readOnly}
          />
          <button
            onClick={rec ? stopRec : startRec}
            disabled={transcribing || readOnly}
            title={rec ? "Stop recording" : "Speak your question"}
            className={`btn h-[46px] w-[46px] !p-0 ${rec ? "bg-red-500/20 text-red-300 ring-1 ring-red-400/50" : "btn-ghost"}`}
          >
            {rec ? "■" : "🎙"}
          </button>
          <button onClick={send} disabled={disabled || !text.trim()} className="btn btn-primary h-[46px] w-[46px] !p-0" title="Send">
            ➤
          </button>
        </div>
      </div>
    </div>
  );
}
