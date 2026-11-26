"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { Logo } from "./ui";

function Row({
  checked,
  onChange,
  title,
  body,
  required,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  title: string;
  body: string;
  required?: boolean;
}) {
  return (
    <label className="card flex cursor-pointer items-start gap-3 p-4 transition hover:border-line-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 accent-amber-500" />
      <div className="flex-1">
        <div className="font-semibold">{title}</div>
        <div className="mt-0.5 text-sm text-ink-2">{body}</div>
      </div>
      {required && <span className="pill bg-amber-500/15 text-amber-300">Required</span>}
    </label>
  );
}

export function ConsentGate() {
  const { update } = useStore();
  const [india, setIndia] = useState(false);
  const [disclaimer, setDisclaimer] = useState(false);
  const [improve, setImprove] = useState(false);

  return (
    <main className="app-glow grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-lg">
        <Logo href="#" />
        <p className="mt-8 text-sm text-ink-3">First sign-in only</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Before you start</h1>
        <div className="mt-6 space-y-3">
          <Row checked={india} onChange={setIndia} required title="Store my business data in India" body="Profiles, chats and uploads stay in Indian Oracle regions." />
          <Row
            checked={disclaimer}
            onChange={setDisclaimer}
            required
            title="I understand this is decision support"
            body="Not legal, tax or investment advice. Check big decisions with a professional."
          />
          <Row checked={improve} onChange={setImprove} title="Let Disha use anonymised questions to improve" body="Optional. You can change this any time in settings." />
        </div>
        <p className="mt-4 text-sm text-ink-3">You can delete a business and all its data at any time from Business memory.</p>
        <button
          disabled={!india || !disclaimer}
          onClick={() => update((s) => ({ ...s, consent: { india, disclaimer, improve, at: Date.now() } }))}
          className="btn btn-primary mt-5 w-full !py-3"
        >
          Agree and continue
        </button>
      </div>
    </main>
  );
}
