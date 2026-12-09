import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { prisma } from "@di/db";
import { EmployeeWizard } from "@/app/(dashboard)/candidates/new/employee-wizard";
import type { OrgTree } from "@/server/services/onboarding.service";
import { findPosition, positionLabel } from "@/lib/jobs";
import { openOffice } from "@/lib/jobs-offices";
import { isJobOfficeAvailable } from "@/server/services/job-vacancy.service";
import { PublicShell } from "@/app/jobs/public-shell";
import { submitLinkedApplicationAction } from "./actions";
import { OtpVerification } from "./otp-verification";
import { candidateOtpCookieName, isCandidateOtpSessionValid } from "@/server/services/candidate-otp.service";

export const metadata: Metadata = { title: "Complete employee application" };
export const dynamic = "force-dynamic";

const NO_ORG: OrgTree = { heads: [], projects: {}, subProjects: {}, designations: {}, allProjects: [], allDesignations: [], districts: [] };

export default async function LinkedCandidateApplicationPage({ params }: PageProps<"/register/[id]">) {
  const { id } = await params;
  const registration = await prisma.candidateRegistration.findFirst({
    where: { id, status: "PENDING" },
    select: {
      id: true,
      fullName: true,
      mobile: true,
      departmentHeadId: true,
      departmentId: true,
      subProjectId: true,
      designationId: true,
      prefix: true,
      firstName: true,
      lastName: true,
      fatherName: true,
      aadhaarLast4: true,
      districtId: true,
      taluka: true,
      positionSlug: true,
      officeId: true,
    },
  });
  if (!registration?.positionSlug || !registration.officeId || !registration.taluka) notFound();

  const position = findPosition(registration.positionSlug);
  const office = openOffice(position, registration.officeId);
  if (!position || !office) notFound();
  if (!(await isJobOfficeAvailable(office.id))) {
    return (
      <PublicShell>
        <div className="rounded-xl border bg-card p-6 text-center">
          <p className="text-lg font-semibold text-destructive">Filled — this position is no longer accepting applications.</p>
        </div>
      </PublicShell>
    );
  }

  const cookieStore = await cookies();
  const otpVerified = isCandidateOtpSessionValid(
    cookieStore.get(candidateOtpCookieName(registration.id))?.value,
    registration.id,
    registration.mobile,
  );

  return (
    <PublicShell wide>
      <div className="mb-6">
        <p className="text-sm font-medium text-primary">Candidate application</p>
        <h1 className="text-2xl font-bold tracking-tight text-brand-navy">{positionLabel(position)}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{office.name} · {registration.taluka} taluka, {position.district}</p>
      </div>
      {otpVerified ? (
        <EmployeeWizard
          org={NO_ORG}
          registration={registration}
          application={{
            slug: position.slug,
            post: positionLabel(position),
            district: position.district,
            taluka: registration.taluka,
            officeId: office.id,
            office: office.name,
            action: submitLinkedApplicationAction,
          }}
        />
      ) : (
        <OtpVerification registrationId={registration.id} mobile={registration.mobile} />
      )}
    </PublicShell>
  );
}
