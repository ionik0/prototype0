// Smoke test for the board orchestrator against live Groq.
// Run: npx tsx --conditions=react-server --env-file=.env.local scripts/smoke-board.ts [stage] [deep]
import { runBoard } from "../src/lib/server/board";
import type { BoardEvent, StageId } from "../src/lib/domain";

const stage = Number(process.argv[2] ?? 2) as StageId;
const deep = process.argv[3] === "deep";
const questions: Record<number, string> = {
  1: "Is there demand for a subscription kulhad chai service for offices in Pune?",
  2: "Should we cut our price from ₹999 to ₹499 to grow faster? Cost per order is about ₹420 and fixed costs are ₹2.5L a month.",
  3: "We have ₹1.2 Cr. How should we split it across hiring, marketing and new cities this year?",
  4: "Should we spend 40% of the Series A on 5 new cities?",
};

const t0 = Date.now();
await runBoard(
  {
    question: questions[stage],
    business: {
      id: "test",
      name: "Kulhad Co.",
      industry: "Food and beverage (D2C)",
      stage,
      capital: stage >= 3 ? 1_20_00_000 : 18_00_000,
      teamSize: [3, 6, 14, 80][stage - 1],
      users: [50, 2400, 9000, 200000][stage - 1],
      payingCustomers: [0, 0, 6200, 150000][stage - 1],
      createdAt: Date.now(),
    },
    mode: deep ? "deep" : "normal",
    window: [],
    facts: ["Price is ₹999 per 12-cup box"],
  },
  (e: BoardEvent) => {
    const s = ((Date.now() - t0) / 1000).toFixed(1).padStart(5);
    if (e.type === "verdict") console.log(s, "VERDICT", JSON.stringify(e.verdict, null, 1).slice(0, 1800));
    else if (e.type === "output") console.log(s, "OUTPUT", e.output.agent, e.output.model, "|", e.output.position, "| calcs:", JSON.stringify(e.output.calcs));
    else console.log(s, e.type, JSON.stringify(e).slice(0, 220));
  },
);
console.log("total", ((Date.now() - t0) / 1000).toFixed(1), "s");
