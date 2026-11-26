# Disha Boardroom: prototype

AI advisory board for Indian startups. Next.js 16 + Clerk + Groq.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
```

`.env.local` needs `GROQ_API_KEY` and the Clerk keys (already present as temporary accountless dev keys;
run `npx clerk auth login` to claim the app, or paste keys from dashboard.clerk.com).

## What's in it

| Route | What |
|---|---|
| `/` | Landing |
| `/sign-in`, `/sign-up` | Clerk login (Google / email code, configured in Clerk) |
| consent gate | One-time India-storage + disclaimer consent after first sign-in |
| `/onboarding` | Add a business, stage picker with "numbers fit Stage N" warning, plan-locked stages |
| `/dashboard` | KPIs, recent sessions, board, profile, decisions to follow up, plans (simulated switch) |
| `/board` | The bot: streaming live board, voice input (Groq Whisper), verdict, Not viable + pivots, Stage 3 cross-check, Stage 4 Normal/Deep |
| `/memory` | Confirm/edit facts, stage moves, decisions, delete business data |

## How a board session runs (`src/lib/server/board.ts`)

1. **Safety**: `gpt-oss-safeguard-20b` blocks illegal requests (e.g. GST evasion) and suggests a legal alternative.
2. **Strategist plan**: `gpt-oss-120b` picks executives allowed for the stage and gives each a sub-question.
3. **Executives** run in parallel, alternating `gpt-oss-20b` / `qwen3.8-27b` to spread rate limits.
   They request **calculators** (`calculators.ts`); numbers come from code, not the model.
4. **Debate**: Stage 3 cross-check (each exec reviews another), Stage 4 Deep = Arguer on a different model + one rebuttal.
5. **Verdict**: Strategist writes the verdict; code enforces "2+ failed checks ⇒ Not viable", no action plan when not viable, and caps confidence when the CFO used no calculator.

Events stream to the browser as NDJSON from `POST /api/board`.

## Prototype shortcuts (to replace)

- Data lives in **localStorage per Clerk user** (`src/lib/store.tsx`). Maps to Alpha DB + DB1–DB4 later.
- Plans/payments are simulated; default plan is Scale so every stage is open.
- Rolling window (last 4 answers: newest in full, older as summaries) is built client-side; move to Redis.
- No uploads/OCR, Tavily search, Langfuse yet.

## Smoke tests (live Groq)

```bash
npx tsx --conditions=react-server --env-file=.env.local scripts/smoke-board.mts 2        # stage 1-4
npx tsx --conditions=react-server --env-file=.env.local scripts/smoke-board.mts 4 deep
npx tsx --conditions=react-server --env-file=.env.local scripts/smoke-safety.mts
```
