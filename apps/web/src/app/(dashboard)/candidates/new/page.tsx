import { REGISTRATIONS_PAGE_ENABLED } from "@/lib/rbac";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, UserPlus } from "lucide-react";
import { prisma } from "@di/db";
import { requireUser } from "@/server/auth/session";
import { getOrgTree } from "@/server/services/onboarding.service";
import { EmployeeWizard, type RegistrationPrefill } from "./employee-wizard";
import { AdminRegistrationForm } from "./admin-registration-form";
import { JOB_POSITIONS } from "@/lib/jobs";
import { officesIn, withVacancyClaims } from "@/lib/jobs-offices";
import { getJobVacancySnapshot } from "@/server/services/job-vacancy.service";

export const metadata: Metadata = { title: "Add employee" };

export default async function NewEmployeePage({ searchParams }: PageProps<"/candidates/new">) {
  const user = await requireUser("candidates:create");
  const sp = await searchParams;
  const regId = typeof sp.registration === "string" && /^[a-z0-9]{1,40}$/i.test(sp.registration) ? sp.registration : null;

  const [org, reg, vacancy] = await Promise.all([
    getOrgTree(user),
    regId
      ? prisma.candidateRegistration.findFirst({
          where: { id: regId, status: "PENDING" },
          select: { id: true, fullName: true, mobile: true, departmentHeadId: true, departmentId: true, subProjectId: true, designationId: true, prefix: true, firstName: true, lastName: true, fatherName: true, aadhaarLast4: true, districtId: true, taluka: true, positionSlug: true, officeId: true },
        })
      : null,
    getJobVacancySnapshot(),
  ]);
  const registration: RegistrationPrefill | undefined = reg ?? undefined;

  return (
    <>
      <div className="mb-6 space-y-4">
        <Link href={registration && REGISTRATIONS_PAGE_ENABLED ? "/registrations" : "/candidates"} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary">
          <ArrowLeft className="size-4" aria-hidden /> {registration && REGISTRATIONS_PAGE_ENABLED ? "Registrations" : "Resource Records"}
        </Link>
        <div className="flex items-center gap-4 rounded-2xl bg-gradient-to-r from-card to-primary/10 p-5 shadow-card ring-1 ring-border/70 sm:gap-5 sm:p-6">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary sm:size-16">
            <UserPlus className="size-7" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-brand-navy sm:text-3xl">Add employee</h1>
            <p className="mt-1 text-sm text-muted-foreground sm:text-base">
              {registration
                ? `Completing the registration from ${registration.fullName}.`
                : "Enter the candidate's basic details, choose the post, and generate a unique application link."}
            </p>
          </div>
        </div>
      </div>
      {registration ? (
        <EmployeeWizard org={org} registration={registration} />
      ) : (
        <AdminRegistrationForm
          org={org}
          jobDistricts={org.districts
            .map((district) => {
              const position = JOB_POSITIONS.find((p) => p.dbName === district.name);
              return position ? { id: district.id, name: district.name, slug: position.slug } : null;
            })
            .filter((d): d is { id: string; name: string; slug: string } => d !== null)}
          talukas={vacancy.talukas}
          offices={Object.fromEntries(JOB_POSITIONS.map((p) => [
            p.slug,
            Object.fromEntries((vacancy.talukas[p.slug] ?? []).map(({ name: taluka }) => [
              taluka,
              withVacancyClaims(officesIn(p.slug, taluka), vacancy.claimedOfficeIds),
            ])),
          ]))}
        />
      )}
    </>
  );
}
