// Shared domain model for Disha Boardroom (client + server safe).

export type AgentId = "ST" | "CEO" | "CFO" | "COO" | "CMO" | "CCO" | "FF";
export type StageId = 1 | 2 | 3 | 4;
export type BoardMode = "normal" | "deep";

export const AGENTS: Record<AgentId, { name: string; role: string; color: string }> = {
  ST: { name: "Strategist", role: "Plans the session, writes the verdict", color: "#f5a524" },
  CEO: { name: "CEO", role: "Priorities, focus, trade-offs", color: "#a78bfa" },
  CFO: { name: "CFO", role: "Margins, runway, break-even", color: "#2dd4bf" },
  COO: { name: "COO", role: "Operations, hiring, execution", color: "#60a5fa" },
  CMO: { name: "CMO", role: "Customers, pricing, market research", color: "#f472b6" },
  CCO: { name: "CCO", role: "Compliance, licences, legal risk", color: "#a3e635" },
  FF: { name: "Funding Finder", role: "Grants, schemes, investors", color: "#fb923c" },
};

export type StageDef = {
  id: StageId;
  name: string;
  capital: string;
  team: string;
  users: string;
  executives: AgentId[];
  debate: string;
  plan: PlanId;
  starters: string[];
};

export const STAGES: Record<StageId, StageDef> = {
  1: {
    id: 1,
    name: "Ideation",
    capital: "₹0 to 10L",
    team: "1 to 5",
    users: "0 to 100 users",
    executives: ["CMO", "FF"],
    debate: "None; Strategist reviews",
    plan: "free",
    starters: [
      "Is there a real market for my idea?",
      "Which government schemes can fund a pre-revenue idea?",
      "Who should my first 10 customers be?",
      "How do I validate demand cheaply?",
    ],
  },
  2: {
    id: 2,
    name: "MVP / Validation",
    capital: "₹0 to 25L",
    team: "2 to 10",
    users: "100 to 5,000 users",
    executives: ["CMO", "CFO", "FF"],
    debate: "None; Strategist reviews",
    plan: "starter",
    starters: [
      "Is my price right?",
      "How long will our money last?",
      "Which grants do we qualify for?",
      "Who should we sell to first?",
    ],
  },
  3: {
    id: 3,
    name: "Early Traction",
    capital: "Above ₹0",
    team: "10 to 50",
    users: "5,000 to 1L paying",
    executives: ["CEO", "CFO", "COO", "CMO", "CCO"],
    debate: "One cross-check round",
    plan: "growth",
    starters: [
      "How should we split our budget across hiring, marketing and new cities?",
      "Should we raise a seed round now or wait?",
      "Which roles should we hire next quarter?",
      "Are we ready to expand to a second city?",
    ],
  },
  4: {
    id: 4,
    name: "Scaling",
    capital: "Above ₹0",
    team: "50 to 500+",
    users: "1L to 10M+ paying",
    executives: ["CEO", "CFO", "COO", "CMO", "CCO"],
    debate: "Normal: cross-check · Deep: Arguer pairs + rebuttal",
    plan: "scale",
    starters: [
      "Should we spend 40% of the Series A on 5 new cities?",
      "Build or buy our logistics layer?",
      "How do we cut CAC by 30% this year?",
      "What should our org look like at 300 people?",
    ],
  },
};

export type PlanId = "free" | "starter" | "growth" | "scale";

export const PLANS: Record<
  PlanId,
  { name: string; price: number; sessions: number; maxStage: StageId; deep: number; perks: string[] }
> = {
  free: { name: "Free", price: 0, sessions: 5, maxStage: 1, deep: 0, perks: ["Stage 1", "Memory of last 3 chats"] },
  starter: { name: "Starter", price: 999, sessions: 30, maxStage: 2, deep: 0, perks: ["Stages 1 to 2", "Full memory, uploads, PDF export"] },
  growth: { name: "Growth", price: 2499, sessions: 40, maxStage: 3, deep: 0, perks: ["Stages 1 to 3", "Cross-check round, follow-ups"] },
  scale: { name: "Scale", price: 5999, sessions: 60, maxStage: 4, deep: 10, perks: ["Stages 1 to 4", "60 sessions + 10 Deep", "Extra Deep ₹149 each"] },
};

export type Business = {
  id: string;
  name: string;
  industry: string;
  stage: StageId;
  capital: number;
  teamSize: number;
  users: number;
  payingCustomers: number;
  notes?: string;
  createdAt: number;
};

/** Suggest the stage that best fits the founder's numbers. */
export function suggestStage(b: Pick<Business, "capital" | "teamSize" | "users" | "payingCustomers">): StageId {
  if (b.teamSize >= 50 || b.payingCustomers >= 100_000) return 4;
  if (b.teamSize >= 10 || b.payingCustomers >= 5_000) return 3;
  if (b.users > 100 || b.capital > 10_00_000 || b.teamSize > 5) return 2;
  return 1;
}

export const INDUSTRIES = [
  "Food and beverage (D2C)",
  "SaaS / B2B software",
  "Fintech",
  "Edtech",
  "Healthtech",
  "E-commerce / retail",
  "Logistics",
  "Agritech",
  "Manufacturing",
  "Services / agency",
  "Other",
];

// ---- Board session wire types ----

export type CalcResult = { tool: string; inputs: Record<string, number>; output: Record<string, number | string> };

export type AgentOutput = {
  agent: AgentId;
  subQuestion: string;
  position: string;
  analysis: string;
  claims: string[];
  calcs: CalcResult[];
  model: string;
};

export type ReviewItem = {
  reviewer: AgentId | "AR";
  target: AgentId;
  comment: string;
  outcome: "Revised" | "Confirmed" | "Risk noted" | "Held";
  revision?: string;
  model: string;
};

export type Verdict = {
  verdict: "viable" | "viable_with_conditions" | "not_viable" | "needs_info";
  headline: string;
  summary: string;
  confidence: number;
  why: { agent: string; text: string }[];
  assumptions: { text: string; status: "confirmed" | "assumed" }[];
  risks: string[];
  disagreement?: string;
  actionPlan: string[];
  checks: { name: string; pass: boolean; note: string }[];
  pivots?: { title: string; detail: string; fixes: string }[];
  sources: string[];
  summary150: string;
};

export type BoardEvent =
  | { type: "step"; id: string; label: string; status: "running" | "done" | "skipped" | "failed"; detail?: string }
  | { type: "agent"; agent: AgentId | "AR"; status: "waiting" | "running" | "done" | "skipped" | "checking" | "revising"; detail?: string }
  | { type: "blocked"; reason: string; suggestion: string }
  | { type: "plan"; tasks: { agent: AgentId; subQuestion: string }[]; skipped: { agent: AgentId; reason: string }[]; note: string }
  | { type: "output"; output: AgentOutput }
  | { type: "review"; item: ReviewItem }
  | { type: "verdict"; verdict: Verdict }
  | { type: "error"; message: string };

export type WindowTurn = { q: string; summary: string };

export type BoardRequest = {
  question: string;
  business: Business;
  mode: BoardMode;
  window: WindowTurn[]; // latest up to 4, oldest first
  lastVerdict?: string; // newest response in full
  facts: string[]; // confirmed facts
};
