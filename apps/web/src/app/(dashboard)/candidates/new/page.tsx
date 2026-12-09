import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@di/db";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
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
      <PageHeader
        title="Add employee"
        description={registration ? `Completing the registration from ${registration.fullName}.` : "Register a new employee in Data Intelligence. Nothing is sent to MahaHRD."}
        actions={
          <Button variant="outline" asChild>
            <Link href={registration ? "/registrations" : "/candidates"}>
              <ArrowLeft /> {registration ? "Registrations" : "Resource Records"}
            </Link>
          </Button>
        }
      />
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
