import Link from "next/link";
import { AGENTS, STAGES, type AgentId, type StageId, type Verdict } from "@/lib/domain";

export function Logo({ href = "/", label = "Disha Boardroom" }: { href?: string; label?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-[15px] font-black text-[#1a1204]">
        D
      </span>
      <span className="font-semibold tracking-tight">{label}</span>
    </Link>
  );
}

export function Avatar({ agent, size = 32, ring }: { agent: AgentId | "AR"; size?: number; ring?: boolean }) {
  const color = agent === "AR" ? "#e5e7eb" : AGENTS[agent].color;
  return (
    <span
      title={agent === "AR" ? "Arguer" : AGENTS[agent].name}
      className="grid shrink-0 place-items-center rounded-full font-bold text-[#0b0d12]"
      style={{
        width: size,
        height: size,
        background: color,
        fontSize: Math.max(9, size * (agent.length > 2 ? 0.3 : 0.36)),
        boxShadow: ring ? "0 0 0 2px #0b0d12" : undefined,
      }}
    >
      {agent}
    </span>
  );
}

export function AvatarStack({ agents, size = 28 }: { agents: (AgentId | "AR")[]; size?: number }) {
  return (
    <span className="flex -space-x-1.5">
      {agents.map((a, i) => (
        <Avatar key={a + i} agent={a} size={size} ring />
      ))}
    </span>
  );
}

export function StagePill({ stage }: { stage: StageId }) {
  return (
    <span className="pill bg-amber-500/15 text-amber-300">
      Stage {stage} · {STAGES[stage].name.split(" /")[0]}
    </span>
  );
}

export const VERDICT_META: Record<Verdict["verdict"], { label: string; cls: string }> = {
  viable: { label: "Viable", cls: "bg-emerald-500/15 text-emerald-300" },
  viable_with_conditions: { label: "Viable, with conditions", cls: "bg-emerald-500/15 text-emerald-300" },
  not_viable: { label: "Not viable", cls: "bg-red-500/15 text-red-300" },
  needs_info: { label: "Needs more info", cls: "bg-sky-500/15 text-sky-300" },
};

export function VerdictBadge({ v }: { v: Verdict["verdict"] }) {
  const m = VERDICT_META[v];
  return <span className={`pill ${m.cls}`}>{m.label}</span>;
}

export function boardFor(stage: StageId): AgentId[] {
  return ["ST", ...STAGES[stage].executives];
}

export function formatINR(n: number) {
  if (n >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(n % 1_00_00_000 ? 1 : 0)} Cr`;
  if (n >= 1_00_000) return `₹${(n / 1_00_000).toFixed(n % 1_00_000 ? 1 : 0)}L`;
  return "₹" + n.toLocaleString("en-IN");
}

export function timeAgo(ts: number) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}
