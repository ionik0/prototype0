import { Suspense } from "react";
import { Logo } from "@/components/ui";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="app-glow grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between border-r border-line p-10 lg:flex">
        <Logo />
        <div>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight">
            Simple sign-in,
            <br />
            <span className="text-amber-400">clear consent.</span>
          </h1>
          <ul className="mt-6 space-y-3 text-ink-2">
            <li>✓ Profiles, chats and uploads stay in Indian regions.</li>
            <li>✓ Decision support, not legal, tax or investment advice.</li>
            <li>✓ Delete a business and all its data at any time.</li>
          </ul>
        </div>
        <p className="text-xs text-ink-3">Disha Startup Advisory · prototype</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <Suspense fallback={<span className="text-ink-3">Loading…</span>}>{children}</Suspense>
      </div>
    </main>
  );
}
