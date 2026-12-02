import type { Metadata } from "next";
import { getOrgTree } from "@/server/services/onboarding.service";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Candidate Registration" };
export const dynamic = "force-dynamic";

/** Public candidate registration (no sign-in). Submissions wait for review in /registrations. */
export default async function RegisterPage() {
  // Unscoped lookups, without districts: only what the form needs.
  const { districts: _d, ...org } = await getOrgTree({ districtScopeIds: [] });
  return (
    <main className="flex min-h-screen items-start justify-center bg-gradient-to-br from-brand-navy to-primary px-4 py-10 sm:items-center">
      <div className="w-full max-w-md rounded-2xl bg-card p-6 shadow-xl sm:p-8">
        <div className="mb-6 space-y-1 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-brand-navy">Candidate Registration</h1>
          <p className="text-sm text-muted-foreground">Please fill in all your details (mandatory to register).</p>
        </div>
        <RegisterForm org={org} />
      </div>
    </main>
  );
}
