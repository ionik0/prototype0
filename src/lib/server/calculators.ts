import "server-only";
import type { CalcResult } from "@/lib/domain";

// "Numbers come from calculators, not the AI." Executives ask for a tool
// with inputs; the code computes the result.

type Calc = {
  description: string;
  inputs: string[];
  run: (i: Record<string, number>) => Record<string, number | string>;
};

const round = (n: number, d = 1) => (Number.isFinite(n) ? Math.round(n * 10 ** d) / 10 ** d : NaN);

export const CALCULATORS: Record<string, Calc> = {
  margin: {
    description: "Unit margin. inputs: price, unit_cost (₹ per unit)",
    inputs: ["price", "unit_cost"],
    run: ({ price, unit_cost }) => ({
      margin_per_unit: round(price - unit_cost, 2),
      margin_pct: round(((price - unit_cost) / price) * 100),
    }),
  },
  break_even: {
    description: "Monthly break-even volume. inputs: fixed_costs_monthly, price, unit_cost",
    inputs: ["fixed_costs_monthly", "price", "unit_cost"],
    run: ({ fixed_costs_monthly, price, unit_cost }): Record<string, number | string> => {
      const m = price - unit_cost;
      if (m <= 0) return { units_per_month: "never (price at or below unit cost)" };
      return { units_per_month: Math.ceil(fixed_costs_monthly / m), revenue_per_month: Math.ceil((fixed_costs_monthly / m) * price) };
    },
  },
  runway: {
    description: "Months of runway. inputs: cash, monthly_burn",
    inputs: ["cash", "monthly_burn"],
    run: ({ cash, monthly_burn }) =>
      monthly_burn <= 0 ? { months: "unlimited (not burning cash)" } : { months: round(cash / monthly_burn) },
  },
  cac_payback: {
    description: "CAC payback in months. inputs: cac, monthly_margin_per_customer",
    inputs: ["cac", "monthly_margin_per_customer"],
    run: ({ cac, monthly_margin_per_customer }) =>
      monthly_margin_per_customer <= 0 ? { months: "never" } : { months: round(cac / monthly_margin_per_customer) },
  },
  price_change: {
    description:
      "Volume needed to keep the same total margin after a price change. inputs: old_price, new_price, unit_cost, current_units",
    inputs: ["old_price", "new_price", "unit_cost", "current_units"],
    run: ({ old_price, new_price, unit_cost, current_units }): Record<string, number | string> => {
      const oldM = old_price - unit_cost;
      const newM = new_price - unit_cost;
      if (newM <= 0) return { required_units: "impossible (new price at or below unit cost)" };
      const req = Math.ceil((oldM * current_units) / newM);
      return { required_units: req, volume_increase_pct: round(((req - current_units) / current_units) * 100) };
    },
  },
  growth: {
    description: "Compound growth. inputs: start_value, monthly_growth_pct, months",
    inputs: ["start_value", "monthly_growth_pct", "months"],
    run: ({ start_value, monthly_growth_pct, months }) => ({
      end_value: Math.round(start_value * (1 + monthly_growth_pct / 100) ** months),
    }),
  },
};

export const CALC_HELP = Object.entries(CALCULATORS)
  .map(([k, c]) => `- ${k}: ${c.description}`)
  .join("\n");

export function runCalcs(reqs: unknown): CalcResult[] {
  if (!Array.isArray(reqs)) return [];
  const out: CalcResult[] = [];
  for (const r of reqs.slice(0, 4)) {
    const tool = String((r as { tool?: string })?.tool ?? "");
    const calc = CALCULATORS[tool];
    const raw = (r as { inputs?: Record<string, unknown> })?.inputs ?? {};
    if (!calc) continue;
    const inputs: Record<string, number> = {};
    let ok = true;
    for (const k of calc.inputs) {
      const v = Number(String(raw[k] ?? "").replace(/[,₹\s]/g, ""));
      if (!Number.isFinite(v)) ok = false;
      inputs[k] = v;
    }
    if (!ok) continue;
    out.push({ tool, inputs, output: calc.run(inputs) });
  }
  return out;
}
