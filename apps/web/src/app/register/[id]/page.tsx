import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@di/db";
import { EmployeeWizard } from "@/app/(dashboard)/candidates/new/employee-wizard";
import type { OrgTree } from "@/server/services/onboarding.service";
import { findPosition, positionLabel } from "@/lib/jobs";
import { openOffice } from "@/lib/jobs-offices";
import { isJobOfficeAvailable } from "@/server/services/job-vacancy.service";
import { PublicShell } from "@/app/jobs/public-shell";
import { CandidateLoginForm } from "@/app/candidate/login/login-form";
import { candidateSession } from "@/server/auth/candidate-session";
import { draftFilesOf, draftProgress, readDraft, registrationLookup, uploadField } from "@/server/services/application-draft.service";
import { saveLinkedDraft, submitLinkedApplicationAction } from "./actions";

export const metadata: Metadata = { title: "Complete employee application" };

const NO_ORG: OrgTree = { heads: [], projects: {}, subProjects: {}, designations: {}, allProjects: [], allDesignations: [], districts: [] };

export default async function LinkedCandidateApplicationPage({ params }: PageProps<"/register/[id]">) {
  const { id } = await params;
  const session = await candidateSession();
  if (!session) return <PublicShell><CandidateLoginForm registrationId={id} /></PublicShell>;
  const registration = await prisma.candidateRegistration.findFirst({
    where: { id, mobile: session.mobile, ...registrationLookup },
    include: { application: { select: { id: true } } },
  });
  if (!registration?.positionSlug || !registration.officeId || !registration.taluka) notFound();
  if (registration.application) redirect("/candidate/applications/" + registration.application.id);
  if (registration.status !== "PENDING") notFound();

  const position = findPosition(registration.positionSlug);
  const office = openOffice(position, registration.officeId);
  if (!position || !office) notFound();
  const unavailable = !(await isJobOfficeAvailable(office.id));
  const draft = readDraft(registration);
  const { id: registrationId, mobile, fullName, prefix, firstName, lastName, fatherName, departmentHeadId, departmentId, subProjectId, designationId } = registration;
  return (
    <PublicShell wide fullNavigation>
      <div className="mb-6">
        <p className="text-sm font-medium text-primary">Candidate application</p>
        <h1 className="text-2xl font-bold tracking-tight text-brand-navy">{positionLabel(position)}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{office.name} · {registration.taluka} taluka, {position.district}</p>
        {unavailable && <p role="status" className="mt-2 text-sm text-destructive">This position has been filled. Your saved draft is still available to review.</p>}
      </div>
      <EmployeeWizard
        org={NO_ORG}
        registration={{ id: registrationId, mobile, fullName, prefix, firstName, lastName, fatherName, departmentHeadId, departmentId, subProjectId, designationId }}
        application={{
          slug: position.slug, post: positionLabel(position), district: position.district, taluka: registration.taluka,
          officeId: office.id, office: office.name, action: submitLinkedApplicationAction, unavailable,
        }}
        draft={{
          fields: draft.fields, aadhaar: draft.aadhaar,
          files: Object.fromEntries(draftFilesOf(registration).map((file) => [uploadField(file), file.name])),
          revision: registration.draftRevision, percent: draftProgress(registration).percent,
          save: saveLinkedDraft.bind(null, registration.id),
        }}
      />
    </PublicShell>
  );
}
