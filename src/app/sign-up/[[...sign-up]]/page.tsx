import { SignUp } from "@clerk/nextjs";
import { AuthShell } from "@/components/AuthShell";

export default function Page() {
  return (
    <AuthShell>
      <SignUp fallbackRedirectUrl="/onboarding" signInUrl="/sign-in" />
    </AuthShell>
  );
}
