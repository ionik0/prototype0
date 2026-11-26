"use client";

// Prototype persistence: everything lives in localStorage, namespaced per Clerk user.
// In the real system this maps to Alpha DB (users, businesses, chats, facts, decisions, quotas)
// and the stage databases DB1-DB4 (messages, verdicts, agent outputs).

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useUser } from "@clerk/nextjs";
import type { AgentOutput, BoardMode, Business, PlanId, ReviewItem, StageId, Verdict } from "./domain";

export type StepState = { id: string; label: string; status: "running" | "done" | "skipped" | "failed"; detail?: string };

export type Turn = {
  id: string;
  question: string;
  mode: BoardMode;
  createdAt: number;
  steps: StepState[];
  planNote?: string;
  skipped?: { agent: string; reason: string }[];
  outputs: AgentOutput[];
  reviews: ReviewItem[];
  verdict?: Verdict;
  blocked?: { reason: string; suggestion: string };
  error?: string;
  durationMs?: number;
};

export type Chat = { id: string; businessId: string; stage: StageId; title: string; createdAt: number; updatedAt: number; turns: Turn[] };
export type Fact = { id: string; businessId: string; text: string; source: string; confirmed: boolean; createdAt: number };
export type Decision = {
  id: string;
  businessId: string;
  chatId: string;
  text: string;
  createdAt: number;
  followUpAt: number;
  status: "open" | "done" | "dropped";
  outcome?: string;
};
export type Consent = { india: boolean; disclaimer: boolean; improve: boolean; at: number };

export type AppState = {
  consent: Consent | null;
  plan: PlanId;
  businesses: Business[];
  activeBusinessId: string | null;
  chats: Chat[];
  facts: Fact[];
  decisions: Decision[];
  usage: { month: string; sessions: number; deep: number };
};

const monthKey = () => new Date().toISOString().slice(0, 7);
const EMPTY: AppState = {
  consent: null,
  plan: "scale", // prototype: every stage unlocked; switch on the dashboard to see plan gating
  businesses: [],
  activeBusinessId: null,
  chats: [],
  facts: [],
  decisions: [],
  usage: { month: monthKey(), sessions: 0, deep: 0 },
};

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

type Ctx = {
  ready: boolean;
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  activeBusiness: Business | null;
};
const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser();
  const key = user ? `disha:v1:${user.id}` : null;
  const [state, setState] = useState<AppState>(EMPTY);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!isLoaded || !key) return;
    let s = EMPTY;
    try {
      const raw = localStorage.getItem(key);
      if (raw) s = { ...EMPTY, ...JSON.parse(raw) };
    } catch {}
    if (s.usage.month !== monthKey()) s = { ...s, usage: { month: monthKey(), sessions: 0, deep: 0 } };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from localStorage once the user is known
    setState(s);
    setReady(true);
  }, [isLoaded, key]);

  const update = useCallback(
    (fn: (s: AppState) => AppState) => {
      setState((prev) => {
        const next = fn(prev);
        if (key) {
          try {
            localStorage.setItem(key, JSON.stringify(next));
          } catch {}
        }
        return next;
      });
    },
    [key],
  );

  const activeBusiness = useMemo(
    () => state.businesses.find((b) => b.id === state.activeBusinessId) ?? state.businesses[0] ?? null,
    [state.businesses, state.activeBusinessId],
  );

  return <StoreCtx.Provider value={{ ready, state, update, activeBusiness }}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error("useStore outside StoreProvider");
  return c;
}
