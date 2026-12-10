import { notFound, redirect } from "next/navigation";
import { prisma } from "@di/db";
import { DOCUMENT_DEFS } from "@di/core";
import { ApplicationFacts, ApplicationProgress, applicationDateTime } from "@/components/application-progress";
import { ClipboardList, FileText, Paperclip } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DetailHeader, SectionTitle, StatusPill } from "../../applications-ui";
import { findPosition, JOB } from "@/lib/jobs";
import { hasPermission } from "@/lib/rbac";
import { DECLARATIONS } from "@/lib/validation/declarations";
import { draftStatus } from "@/lib/validation/application-progress";
import { eligibleHrUsers, hrAssigneeSelect, hrJobAccessFilter, requireApplicationReviewer } from "@/server/services/hr-application-scope";
import { isHrReviewField } from "@/lib/hr-application-answers";
import { HrAssignmentForm } from "../../hr-controls";
import { audit } from "@/server/security/audit";
import { adminRegistrationScope, applicationOrg, draftFilesOf, draftProgress, linkedApplicationId, readDraft, registrationLookup } from "@/server/services/application-draft.service";
import { canViewFile } from "@/server/services/job-application.service";

const bankFields = new Set(["bankName", "bankBranch", "accountNumber", "ifsc", "accountHolder", "upi"]);
const identityFields = new Set(["pan", "voterNo", "passportNo", "drivingLicenceNo", "rationCardNo", "residenceProofNo", "uan", "pfNo", "esicNo"]);
const declarationLabels = new Map(DECLARATIONS.flatMap((section) => section.items.map((item) => ["decl." + item.key, item.title] as const)));

function fieldLabel(key: string) {
  return declarationLabels.get(key) ?? key.replaceAll(".", " / ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());
}

export const metadata = { title: "Incomplete application" };

export default async function DraftApplicationPage({ params }: PageProps<"/applications/drafts/[id]">) {
  const user = await requireApplicationReviewer();
  const hr = user.role === "HR";
  const { id } = await params;
  const row = await prisma.candidateRegistration.findFirst({
    where: { id, ...registrationLookup, ...(hr ? await hrJobAccessFilter(user.id) : adminRegistrationScope(user)) },
    include: { ...applicationOrg, district: { select: { name: true } }, hrAssignee: { select: hrAssigneeSelect }, application: { select: { id: true } } },
  });
  if (!row) notFound();
  if (row.application) redirect("/applications/" + row.application.id);
  if (hr ? row.status !== "PENDING" : row.status === "APPROVED") notFound();

  const assignees = user.role === "SUPER_ADMIN" && row.status === "PENDING" ? await eligibleHrUsers() : null;
  const { percent, completed, pending } = draftProgress(row);
  const { fields, aadhaar } = readDraft(row);
  const bank = hasPermission(user.permissions, "candidates:read_bank");
  const identity = hasPermission(user.permissions, "documents:read_identity");
  const saved: [string, React.ReactNode][] = Object.entries(fields).flatMap(([key, value]) => {
    if (!value.trim() || (hr && !isHrReviewField(key)) || (bankFields.has(key) && !bank) || (identityFields.has(key) && !identity)) return [];
    return [[fieldLabel(key), value === "on" ? "Yes" : value]];
  });
  if (identity && aadhaar) saved.push(["Aadhaar ending in", aadhaar]);
  const files = draftFilesOf(row).filter((file) => canViewFile(user, file));
  if (row.lastActivityAt) await audit("DOCUMENT_VIEW", { userId: user.id, target: id, metadata: { context: "application-draft" } });

  return (
    <>
      <DetailHeader
        back={hr ? { href: "/applications/hr?status=INCOMPLETE", label: "Incomplete applications" } : { href: "/applications?status=DRAFTS", label: "Drafts" }}
        name={row.fullName}
        meta={`Application ${linkedApplicationId(row.id)} · not submitted yet`}
        status={<StatusPill tone={row.status === "REJECTED" ? "REJECTED" : null}>{row.status === "REJECTED" ? "Rejected" : draftStatus(percent, row.lastActivityAt)}</StatusPill>}
      />
      <div className="space-y-6">
        <Card>
          <CardHeader className="border-b"><CardTitle><SectionTitle icon={ClipboardList}>Application progress</SectionTitle></CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <ApplicationFacts facts={[
              ["Application ID", linkedApplicationId(row.id)], ["Mobile number", row.mobile],
              ["Job", row.designation?.name ?? JOB.title], ["Department", row.departmentHead.name],
              ["District", row.district?.name ?? findPosition(row.positionSlug ?? "")?.district],
              ["Project", row.department?.name], ["Sub-project", row.subProject?.name],
              ["Last saved", applicationDateTime(row.lastActivityAt)], ["Submission", "Not submitted"],
              ["Completed sections", completed.join(", ") || "—"], ["Pending sections", pending.join(", ") || "—"],
            ]} />
            <ApplicationProgress percent={percent} />
            {assignees && <HrAssignmentForm id={row.id} type="draft" assigned={row.hrAssignee} users={assignees} />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="border-b"><CardTitle><SectionTitle icon={FileText}>Saved form answers</SectionTitle></CardTitle></CardHeader>
          <CardContent>{saved.length ? <ApplicationFacts facts={saved} /> : <p className="text-sm text-muted-foreground">No form answers have been saved.</p>}</CardContent>
        </Card>
        {files.length > 0 && (
          <Card>
            <CardHeader className="border-b"><CardTitle><SectionTitle icon={Paperclip}>Saved documents</SectionTitle></CardTitle></CardHeader>
            <CardContent><ApplicationFacts facts={files.map((file) => [(DOCUMENT_DEFS[file.kind]?.label ?? file.kind) + (file.slot ? " #" + file.slot : ""), file.name])} /></CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
