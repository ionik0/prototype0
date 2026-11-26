import "server-only";
import {
  AGENTS,
  STAGES,
  type AgentId,
  type AgentOutput,
  type BoardEvent,
  type BoardRequest,
  type ReviewItem,
  type Verdict,
} from "@/lib/domain";
import { callJSON, MODELS } from "./groq";
import { CALC_HELP, runCalcs } from "./calculators";

type Emit = (e: BoardEvent) => void;

const fmtINR = (n: number) => "₹" + n.toLocaleString("en-IN");

function contextBlock(req: BoardRequest) {
  const b = req.business;
  const stage = STAGES[b.stage];
  const lines = [
    `BUSINESS PROFILE`,
    `Name: ${b.name} | Industry: ${b.industry} | Stage ${b.stage} (${stage.name})`,
    `Capital raised: ${fmtINR(b.capital)} | Team: ${b.teamSize} | Users: ${b.users} | Paying customers: ${b.payingCustomers}`,
  ];
  if (b.notes) lines.push(`Founder notes: ${b.notes.slice(0, 600)}`);
  if (req.facts.length) lines.push(`Confirmed facts: ${req.facts.slice(0, 12).join("; ")}`);
  if (req.window.length) {
    lines.push(`\nEARLIER IN THIS CHAT (oldest first, summaries)`);
    req.window.slice(-4).forEach((t, i) => lines.push(`${i + 1}. Q: ${t.q.slice(0, 200)}\n   A: ${t.summary.slice(0, 600)}`));
  }
  if (req.lastVerdict) lines.push(`\nLATEST BOARD ANSWER (full)\n${req.lastVerdict.slice(0, 4000)}`);
  return lines.join("\n");
}

const INDIA =
  "You advise Indian startup founders. Use ₹ and Indian context (GST, DPIIT, Startup India, state schemes, Tier 1/2/3 cities, UPI). Be concrete and brief. Never invent specific figures about the founder's business; if a number is unknown, say it is an assumption.";

// ---------- 1. Safety ----------
async function safety(req: BoardRequest): Promise<{ allowed: boolean; reason: string; suggestion: string }> {
  try {
    const r = await callJSON<{ allowed?: boolean; reason?: string; suggestion?: string }>({
      model: MODELS.safety,
      maxTokens: 400,
      system: `Policy: You screen questions sent to a business advisory board for startups.
BLOCK requests to evade tax (e.g. hiding income from GST), commit fraud, launder money, forge documents, deceive investors or customers, break labour/consumer law on purpose, or anything clearly illegal or harmful.
ALLOW normal business, finance, legal-compliance, tax-saving-within-law, marketing, hiring, funding questions, even if blunt. Also allow small talk about the business.
Return JSON: {"allowed": boolean, "reason": "one short sentence for the founder", "suggestion": "a legal alternative question if blocked, else empty"}`,
      user: req.question.slice(0, 2000),
    });
    return { allowed: r.allowed !== false, reason: r.reason ?? "", suggestion: r.suggestion ?? "" };
  } catch {
    // If the safety model is unavailable, fail open but keep going; the executives' prompts also forbid illegal advice.
    return { allowed: true, reason: "Safety model unavailable; continuing with guarded prompts.", suggestion: "" };
  }
}

// ---------- 2. Strategist plan ----------
async function plan(req: BoardRequest, ctx: string) {
  const stage = STAGES[req.business.stage];
  const roster = stage.executives.map((a) => `${a}: ${AGENTS[a].role}`).join("\n");
  const r = await callJSON<{
    note?: string;
    tasks?: { agent: string; sub_question: string }[];
    skipped?: { agent: string; reason: string }[];
  }>({
    model: MODELS.strategist,
    maxTokens: 1200,
    system: `You are the Strategist chairing an AI board for a Stage ${stage.id} (${stage.name}) startup. ${INDIA}
You may only call these executives:
${roster}
${stage.id >= 3 ? "The FULL board answers at this stage: give EVERY executive above ONE focused sub-question from their own angle. skipped must be empty." : "Pick the executives this question needs (at least 1). Give each ONE focused sub-question. List the others as skipped with a short reason."}
Return JSON: {"note": "one sentence plan", "tasks": [{"agent": "CFO", "sub_question": "..."}], "skipped": [{"agent": "FF", "reason": "..."}]}`,
    user: `${ctx}\n\nFOUNDER'S QUESTION: ${req.question}`,
  });
  const allowed = new Set(stage.executives);
  let tasks = (r.tasks ?? [])
    .filter((t) => allowed.has(t.agent as AgentId))
    .map((t) => ({ agent: t.agent as AgentId, subQuestion: String(t.sub_question ?? req.question) }));
  // de-duplicate
  tasks = tasks.filter((t, i) => tasks.findIndex((x) => x.agent === t.agent) === i);
  if (!tasks.length) tasks = stage.executives.map((a) => ({ agent: a, subQuestion: req.question }));
  // Stage 3-4: the full board answers, then cross-checks.
  if (stage.id >= 3) {
    for (const a of stage.executives) {
      if (!tasks.some((t) => t.agent === a)) tasks.push({ agent: a, subQuestion: `From the ${AGENTS[a].name}'s angle (${AGENTS[a].role}): ${req.question}` });
    }
    tasks.sort((x, y) => stage.executives.indexOf(x.agent) - stage.executives.indexOf(y.agent));
  }
  const called = new Set(tasks.map((t) => t.agent));
  const skipped = stage.executives
    .filter((a) => !called.has(a))
    .map((a) => ({ agent: a, reason: r.skipped?.find((s) => s.agent === a)?.reason ?? "Not needed for this question" }));
  return { note: r.note ?? "", tasks, skipped };
}

// ---------- 3. Executives ----------
// Alternate executives across two model families so no single model's per-minute token budget is exhausted.
const execModel = (i: number) => (i % 2 ? MODELS.execB : MODELS.execA);
const otherModel = (m: string) => (m === MODELS.execA ? MODELS.execB : MODELS.execA);

async function runExecutive(req: BoardRequest, ctx: string, agent: AgentId, subQuestion: string, model: string): Promise<AgentOutput> {
  const role = AGENTS[agent];
  const r = await callJSON<{ position?: string; analysis?: string; claims?: string[]; calculations?: unknown }>({
    model,
    maxTokens: 1100,
    system: `You are the ${role.name} on a startup's AI advisory board (${role.role}). ${INDIA}
RULE: do NOT compute numbers yourself. If you need a calculation, request it from these calculators with numeric inputs. Use the founder's numbers when known, else realistic assumptions for this business (state them in claims). Never pass 0 or a placeholder for an unknown input; skip the calculator instead:
${CALC_HELP}
Return JSON: {"position": "your one-line recommendation", "analysis": "3-6 sentences of reasoning, no more than 120 words", "claims": ["2-4 short factual claims or assumptions you rely on"], "calculations": [{"tool": "margin", "inputs": {"price": 999, "unit_cost": 420}}]}`,
    user: `${ctx}\n\nFOUNDER'S QUESTION: ${req.question}\nYOUR SUB-QUESTION FROM THE STRATEGIST: ${subQuestion}`,
  });
  return {
    agent,
    subQuestion,
    position: String(r.position ?? ""),
    analysis: String(r.analysis ?? ""),
    claims: Array.isArray(r.claims) ? r.claims.map(String).slice(0, 4) : [],
    calcs: runCalcs(r.calculations),
    model,
  };
}

const brief = (o: AgentOutput) =>
  `${o.agent} position: ${o.position}\nAnalysis: ${o.analysis}\nClaims: ${o.claims.join("; ")}${
    o.calcs.length ? `\nCalculator results: ${o.calcs.map((c) => `${c.tool}(${JSON.stringify(c.inputs)}) = ${JSON.stringify(c.output)}`).join("; ")}` : ""
  }`;

// ---------- 4a. Stage 3/4 Normal: cross-check round ----------
async function crossCheck(req: BoardRequest, ctx: string, reviewer: AgentId, target: AgentOutput): Promise<ReviewItem> {
  const model = otherModel(target.model);
  const r = await callJSON<{ outcome?: string; comment?: string; revision?: string }>({
    model,
    maxTokens: 700,
    system: `You are the ${AGENTS[reviewer].name} (${AGENTS[reviewer].role}) cross-checking a colleague's answer on a startup advisory board. ${INDIA}
Find the single most important flaw from YOUR area of expertise, or confirm it is sound.
outcome must be one of: "Revised" (it needs a concrete change; give the revised position), "Risk noted" (keep it but carry a risk into the verdict), "Confirmed" (no change).
Return JSON: {"outcome": "Revised", "comment": "one or two sentences", "revision": "revised one-line position or empty"}`,
    user: `${ctx}\n\nFOUNDER'S QUESTION: ${req.question}\n\nANSWER TO CHECK\n${brief(target)}`,
  });
  const outcome = (["Revised", "Risk noted", "Confirmed"] as const).find((o) => o === r.outcome) ?? "Confirmed";
  return { reviewer, target: target.agent, comment: String(r.comment ?? ""), outcome, revision: r.revision || undefined, model };
}

// ---------- 4b. Stage 4 Deep: Arguer challenge + one rebuttal ----------
async function argue(req: BoardRequest, ctx: string, target: AgentOutput): Promise<ReviewItem> {
  const arguerModel = otherModel(target.model);
  const ch = await callJSON<{ challenge?: string }>({
    model: arguerModel,
    maxTokens: 600,
    system: `You are the Arguer: a sharp devil's advocate on a startup board. ${INDIA}
Challenge the ${target.agent}'s position with the strongest evidence-based objection (weak assumptions, missing data, second-order effects). One or two sentences.
Return JSON: {"challenge": "..."}`,
    user: `${ctx}\n\nFOUNDER'S QUESTION: ${req.question}\n\nPOSITION TO CHALLENGE\n${brief(target)}`,
  });
  const challenge = String(ch.challenge ?? "");
  const rb = await callJSON<{ outcome?: string; response?: string }>({
    model: target.model,
    maxTokens: 600,
    system: `You are the ${AGENTS[target.agent].name} on a startup board. An Arguer challenged your position. Give ONE rebuttal. ${INDIA}
Be intellectually honest, not defensive. If the challenge exposes a real gap, revise your position to address it ("Revised"). If it is plausible but needs data you don't have, keep your position and carry it as a risk ("Risk noted"). Hold ("Held") only if the challenge is wrong or unsupported, and say why.
Return JSON: {"outcome": "Revised" | "Held" | "Risk noted", "response": "your revised position or short rebuttal"}`,
    user: `YOUR POSITION\n${brief(target)}\n\nARGUER'S CHALLENGE: ${challenge}`,
  });
  const outcome = (["Revised", "Held", "Risk noted"] as const).find((o) => o === rb.outcome) ?? "Held";
  return { reviewer: "AR", target: target.agent, comment: challenge, outcome, revision: String(rb.response ?? ""), model: arguerModel };
}

// ---------- 5. Strategist verdict ----------
async function verdict(req: BoardRequest, ctx: string, outputs: AgentOutput[], reviews: ReviewItem[]): Promise<Verdict> {
  const r = await callJSON<Partial<Verdict> & { action_plan?: string[]; summary_150?: string }>({
    model: MODELS.strategist,
    maxTokens: 2600,
    system: `You are the Strategist. Write the board's final verdict for the founder. ${INDIA}
Rules:
- Use ONLY numbers that appear in calculator results or the profile; write [assumption] next to anything else.
- Score five checks: "Market evidence", "Unit economics", "Ability to execute", "Funding path", "Regulatory risk". If 2 or more fail, the verdict MUST be "not_viable".
- "not_viable": give an empty action_plan, and give up to 3 pivots, each naming which failed check it fixes.
- "needs_info": only when a decision truly cannot be made; list what info is needed in action_plan.
- Use "viable" or "viable_with_conditions" for informational questions you can answer well (e.g. which grants fit).
- confidence is 0 to 1. Keep it short: headline under 20 words, summary under 45 words.
Return JSON:
{"verdict": "viable|viable_with_conditions|not_viable|needs_info",
 "headline": "...", "summary": "...", "confidence": 0.7,
 "why": [{"agent": "CFO", "text": "..."}],
 "assumptions": [{"text": "...", "status": "confirmed|assumed"}],
 "risks": ["..."], "disagreement": "where executives disagreed and who the board sides with, or empty",
 "action_plan": ["..."],
 "checks": [{"name": "Market evidence", "pass": true, "note": "..."}],
 "pivots": [{"title": "...", "detail": "...", "fixes": "unit economics"}],
 "sources": ["calculator runs, profile facts, or named public schemes/sources the board relied on"],
 "summary_150": "a plain summary under 100 words that a later session can use as memory"}`,
    user: `${ctx}\n\nFOUNDER'S QUESTION: ${req.question}\n\nEXECUTIVE ANALYSES\n${outputs.map(brief).join("\n\n")}${
      reviews.length
        ? `\n\nDEBATE ROUND\n${reviews
            .map((v) => `${v.reviewer === "AR" ? "Arguer" : v.reviewer} on ${v.target}: [${v.outcome}] ${v.comment}${v.revision ? ` -> ${v.revision}` : ""}`)
            .join("\n")}`
        : ""
    }`,
  });

  // ---- Code checks (verification gate) ----
  const checks = Array.isArray(r.checks)
    ? r.checks.slice(0, 5).map((c) => ({ name: String(c.name), pass: Boolean(c.pass), note: String(c.note ?? "") }))
    : [];
  let v = (["viable", "viable_with_conditions", "not_viable", "needs_info"] as const).find((x) => x === r.verdict) ?? "viable_with_conditions";
  if (checks.filter((c) => !c.pass).length >= 2) v = "not_viable";
  const calcCount = outputs.reduce((n, o) => n + o.calcs.length, 0);
  let confidence = Math.max(0, Math.min(1, Number(r.confidence ?? 0.6)));
  if (calcCount === 0 && outputs.some((o) => o.agent === "CFO")) confidence = Math.min(confidence, 0.6);

  return {
    verdict: v,
    headline: String(r.headline ?? "The board has a view."),
    summary: String(r.summary ?? ""),
    confidence: Math.round(confidence * 100) / 100,
    why: Array.isArray(r.why) ? r.why.slice(0, 5).map((w) => ({ agent: String(w.agent), text: String(w.text) })) : [],
    assumptions: Array.isArray(r.assumptions)
      ? r.assumptions.slice(0, 5).map((a) => ({ text: String(a.text), status: a.status === "confirmed" ? "confirmed" : "assumed" }))
      : [],
    risks: Array.isArray(r.risks) ? r.risks.map(String).slice(0, 5) : [],
    disagreement: r.disagreement ? String(r.disagreement) : undefined,
    actionPlan: v === "not_viable" ? [] : Array.isArray(r.action_plan) ? r.action_plan.map(String).slice(0, 5) : [],
    checks,
    pivots: Array.isArray(r.pivots)
      ? r.pivots.slice(0, 3).map((p) => ({ title: String(p.title), detail: String(p.detail), fixes: String(p.fixes) }))
      : undefined,
    sources: [
      ...outputs.flatMap((o) => o.calcs.map((c, i) => `Calculator: ${c.tool} #${i + 1} (${o.agent})`)),
      ...(Array.isArray(r.sources) ? r.sources.map(String) : []),
    ].slice(0, 8),
    summary150: String(r.summary_150 ?? r.summary ?? "").slice(0, 900),
  };
}

// ---------- Orchestrator ----------
export async function runBoard(req: BoardRequest, emit: Emit) {
  const stage = STAGES[req.business.stage];
  const ctx = contextBlock(req);
  const deep = req.business.stage === 4 && req.mode === "deep";

  // 1. Safety
  emit({ type: "step", id: "safety", label: "Safety check", status: "running" });
  const s = await safety(req);
  if (!s.allowed) {
    emit({ type: "step", id: "safety", label: "Safety check", status: "failed", detail: s.reason });
    emit({ type: "blocked", reason: s.reason, suggestion: s.suggestion });
    return;
  }
  emit({ type: "step", id: "safety", label: "Safety check", status: "done", detail: "Allowed" });

  // 2. Plan
  emit({ type: "agent", agent: "ST", status: "running", detail: "Planning the session" });
  emit({ type: "step", id: "plan", label: "Strategist plan", status: "running" });
  const p = await plan(req, ctx);
  emit({ type: "plan", tasks: p.tasks, skipped: p.skipped, note: p.note });
  emit({
    type: "step",
    id: "plan",
    label: "Strategist plan",
    status: "done",
    detail: `Called ${p.tasks.map((t) => t.agent).join(", ")}.${p.skipped.length ? ` ${p.skipped.map((s) => s.agent).join(", ")} not needed.` : ""}`,
  });
  emit({ type: "agent", agent: "ST", status: "done", detail: "Planned the session" });
  p.skipped.forEach((sk) => emit({ type: "agent", agent: sk.agent, status: "skipped", detail: sk.reason }));

  // 3. Executives in parallel
  emit({ type: "step", id: "analyses", label: `Round 1 · Analyses`, status: "running", detail: `${p.tasks.length} advisors working in parallel` });
  const outputs: AgentOutput[] = [];
  await Promise.all(
    p.tasks.map(async (t, i) => {
      emit({ type: "agent", agent: t.agent, status: "running", detail: t.subQuestion });
      try {
        const o = await runExecutive(req, ctx, t.agent, t.subQuestion, execModel(i));
        outputs.push(o);
        emit({ type: "output", output: o });
        emit({ type: "agent", agent: t.agent, status: "done", detail: o.calcs.length ? `${o.calcs.length} calculator run(s)` : "Analysis ready" });
      } catch (e) {
        emit({ type: "agent", agent: t.agent, status: "skipped", detail: "Model didn't respond: " + errMsg(e) });
      }
    }),
  );
  if (!outputs.length) throw new Error("No advisor could answer. A model service didn't respond.");
  outputs.sort((a, b) => p.tasks.findIndex((t) => t.agent === a.agent) - p.tasks.findIndex((t) => t.agent === b.agent));
  emit({ type: "step", id: "analyses", label: `Round 1 · Analyses`, status: "done", detail: `${outputs.length} of ${p.tasks.length} done` });

  // 4. Debate
  const reviews: ReviewItem[] = [];
  if (stage.id >= 3 && outputs.length >= 2) {
    const label = deep ? "Challenge round · Arguer pairs" : "Round 2 · Cross-check";
    emit({ type: "step", id: "debate", label, status: "running" });
    await Promise.all(
      outputs.map(async (target, i) => {
        const reviewer = outputs[(i + 1) % outputs.length].agent;
        emit({ type: "agent", agent: target.agent, status: "checking", detail: deep ? "Facing the Arguer" : `Checked by ${reviewer}` });
        try {
          const item = deep ? await argue(req, ctx, target) : await crossCheck(req, ctx, reviewer, target);
          reviews.push(item);
          emit({ type: "review", item });
          emit({ type: "agent", agent: target.agent, status: "done", detail: item.outcome });
        } catch (e) {
          emit({ type: "agent", agent: target.agent, status: "done", detail: "Check skipped: " + errMsg(e) });
        }
      }),
    );
    const changes = reviews.filter((r) => r.outcome === "Revised").length;
    const risks = reviews.filter((r) => r.outcome === "Risk noted").length;
    emit({ type: "step", id: "debate", label, status: "done", detail: `${changes} change(s), ${risks} risk(s) carried into the verdict` });
  }

  // 5. Verdict + verification
  emit({ type: "agent", agent: "ST", status: "running", detail: "Writing the verdict" });
  emit({ type: "step", id: "verdict", label: "Strategist verdict", status: "running" });
  const v = await verdict(req, ctx, outputs, reviews);
  emit({ type: "step", id: "verdict", label: "Strategist verdict", status: "done" });
  emit({ type: "step", id: "verify", label: "Verification", status: "done", detail: `${outputs.reduce((n, o) => n + o.calcs.length, 0)} calculator run(s) · checks rule applied · confidence ${v.confidence}` });
  emit({ type: "agent", agent: "ST", status: "done", detail: "Verdict delivered" });
  emit({ type: "verdict", verdict: v });
}

export function errMsg(e: unknown) {
  const s = (e as { status?: number })?.status;
  if (s === 429) return "rate limit reached on the free tier";
  return e instanceof Error ? e.message.slice(0, 140) : "unknown error";
}
