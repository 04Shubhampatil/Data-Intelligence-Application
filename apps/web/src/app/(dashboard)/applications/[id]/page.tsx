import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ClipboardList, Download, Eye, FileText, History, Lock, UserRound, Users } from "lucide-react";
import { DOCUMENT_DEFS } from "@di/core";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DetailHeader, SectionTitle, StatusPill } from "../applications-ui";
import { eligibleHrUsers, requireApplicationReviewer } from "@/server/services/hr-application-scope";
import { applicationAnswers, canViewFile, filesOf, getApplicationReview, getVacancyApplicants, referenceOf } from "@/server/services/job-application.service";
import { formatDateTime } from "@/lib/format";
import { audit } from "@/server/security/audit";
import { withBase } from "@/lib/base-path";
import { findPosition, JOB, STATUS_LABEL } from "@/lib/jobs";
import { StatusActions } from "../status-actions";
import { ApplicationProgress, applicationDateTime } from "@/components/application-progress";
import { HrAssignmentForm } from "../hr-controls";
import { allSubmittedAnswers, hrSubmittedAnswers } from "@/lib/hr-application-answers";
import { hasPermission } from "@/lib/rbac";
import { REQUIRED_SECTIONS } from "@/lib/validation/application-progress";

export const metadata: Metadata = { title: "Job application" };

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-brand-navy">{value}</dd>
    </div>
  );
}

/** One application: who applied, for which post, and every attached file. The full answers are in the form PDF. */
export default async function ApplicationPage({ params }: PageProps<"/applications/[id]">) {
  const user = await requireApplicationReviewer();
  const hr = user.role === "HR";
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/.test(id)) notFound();
  const app = await getApplicationReview(id, user);
  if (!app) notFound();

  const position = findPosition(app.positionSlug);
  const assignees = user.role === "SUPER_ADMIN" ? await eligibleHrUsers() : null;
  const vacancy = app.officeId ? await getVacancyApplicants(app.officeId, user) : null;
  // Another candidate holds this vacancy: this one can no longer be selected.
  const filledByOther = !!vacancy?.selectedId && vacancy.selectedId !== app.id;
  // HR and Super Admin check the candidate's answers on this page; other roles get them only through the logged PDF download.
  const showAnswers = hr || user.role === "SUPER_ADMIN";
  const savedAnswers = !showAnswers ? [] : hr ? hrSubmittedAnswers(applicationAnswers(app)) : allSubmittedAnswers(applicationAnswers(app), {
    bank: hasPermission(user.permissions, "candidates:read_bank"),
    identity: hasPermission(user.permissions, "documents:read_identity"),
  });
  if (showAnswers) await audit("DOCUMENT_VIEW", { userId: user.id, target: app.id, metadata: { context: "job-application-answers" } });
  // The generated form first (it holds every answer), then the uploads in the order they were given.
  const files = filesOf(app)
    .map((f, index) => ({ f, index }))
    .filter(({ f }) => !hr || canViewFile(user, f))
    .sort((a, b) => Number(b.f.kind === "ONBOARDING_FORM") - Number(a.f.kind === "ONBOARDING_FORM"));
  const href = (index: number, inline: boolean) => withBase(`/api/applications/${app.id}/files/${index}${inline ? "?inline=1" : ""}`);

  return (
    <>
      <DetailHeader
        back={{ href: hr ? "/applications/hr" : `/applications?status=${app.status}`, label: "Job applications" }}
        name={app.fullName}
        meta={`Application ${referenceOf(app.id)} · received ${formatDateTime(app.createdAt)}`}
        status={<StatusPill tone={app.status}>{STATUS_LABEL[app.status]}</StatusPill>}
      />

      <div className="space-y-6">
        <Card>
          <CardHeader className="border-b">
            <CardTitle><SectionTitle icon={ClipboardList}>Application</SectionTitle></CardTitle>
            <CardDescription>Applicants are not employees; this record stays out of Resource Records.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Application ID" value={app.id} />
              <Field label="Post" value={app.registration?.designation?.name ?? JOB.title} />
              <Field label="Department" value={app.registration?.departmentHead.name ?? "—"} />
              <Field label="Project" value={app.registration?.department?.name ?? "—"} />
              <Field label="Sub-project" value={app.registration?.subProject?.name ?? "—"} />
              <Field label="District" value={position?.district ?? app.district?.name ?? "—"} />
              <Field label="Mobile" value={<span className="tabular-nums">{app.mobile}</span>} />
              <Field label="Taluka" value={<span lang="mr">{app.taluka ?? "—"}</span>} />
              <Field label="Dispensary" value={<span lang="mr">{app.office ?? "—"}</span>} />
              {app.reviewedAt && <Field label="Last decision" value={formatDateTime(app.reviewedAt)} />}
              {app.reviewNote && <Field label={app.status === "REJECTED" ? "Rejection reason" : "Note"} value={app.reviewNote} />}
              <Field label="Last activity" value={applicationDateTime(app.reviewedAt ?? app.createdAt)} />
              <Field label="Completed sections" value={REQUIRED_SECTIONS.join(", ")} />
              <Field label="Pending sections" value="None" />
            </dl>
            <ApplicationProgress percent={100} />
            {assignees && <HrAssignmentForm id={app.id} type="submitted" assigned={app.hrAssignee} users={assignees} />}
            <div className="border-t pt-5">
              <div className="max-w-sm"><StatusActions id={app.id} status={app.status} hr={hr} onDetail canSelect={!filledByOther} /></div>
              {filledByOther && <p className="mt-2 text-sm text-muted-foreground">Another candidate has been selected for this vacancy, so this candidate can&apos;t be selected.</p>}
            </div>
          </CardContent>
        </Card>

        {vacancy && <Card>
          <CardHeader className="border-b">
            <CardTitle><SectionTitle icon={Users}>Applicants for this vacancy</SectionTitle></CardTitle>
            <CardDescription>
              {vacancy.selectedId ? "Filled: a candidate has been selected." : "Open: no candidate has been selected yet."}{" "}
              {vacancy.rows.length} {vacancy.rows.length === 1 ? "application" : "applications"} for this dispensary.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="divide-y">
              {vacancy.rows.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  {row.id === app.id
                    ? <span className="font-medium text-brand-navy">{row.fullName} (this application)</span>
                    : <Link href={`/applications/${row.id}`} className="font-medium text-primary hover:underline">{row.fullName}</Link>}
                  <p className="text-xs text-muted-foreground">{referenceOf(row.id)} · applied {formatDateTime(row.createdAt)}</p>
                </div>
                <StatusPill tone={row.status}>{STATUS_LABEL[row.status]}</StatusPill>
              </li>)}
            </ol>
          </CardContent>
        </Card>}
        {showAnswers && <Card>
          <CardHeader className="border-b">
            <CardTitle><SectionTitle icon={UserRound}>Saved application information</SectionTitle></CardTitle>
            <CardDescription>The details the candidate entered in the form. Check them against the documents below.</CardDescription>
          </CardHeader>
          <CardContent>
            {savedAnswers.length ? <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {savedAnswers.map(([label, value]) => <Field key={label} label={label} value={value} />)}
            </dl> : <p className="text-sm text-muted-foreground">No review fields are available.</p>}
          </CardContent>
        </Card>}
        <Card>
          <CardHeader className="border-b"><CardTitle><SectionTitle icon={History}>Decision history</SectionTitle></CardTitle></CardHeader>
          <CardContent>
            {app.decisions.length ? <ol className="divide-y">
              {app.decisions.map((entry) => <li key={entry.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone={entry.status}>{STATUS_LABEL[entry.status]}</StatusPill>
                  <span>{entry.reviewerName ?? entry.reviewerId ?? "Reviewer unavailable"}{entry.reviewerRole === "HR" && " (HR)"}</span>
                  <time dateTime={entry.decidedAt.toISOString()} className="text-muted-foreground">{applicationDateTime(entry.decidedAt)}</time>
                </div>
                {entry.reason && <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{entry.reason}</p>}
              </li>)}
            </ol> : <p className="text-sm text-muted-foreground">No decisions yet.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="border-b">
            <CardTitle><SectionTitle icon={FileText}>Form and documents</SectionTitle></CardTitle>
            <CardDescription>
              {hr ? "Documents available for HR review." : "The onboarding form holds every answer and the signed declarations. Files are stored encrypted; each view and download is logged."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {files.length === 0 ? (
              <p className="text-sm text-muted-foreground">No files were attached.</p>
            ) : (
              <ul role="list" className="divide-y">
                {files.map(({ f, index }) => {
                  const def = DOCUMENT_DEFS[f.kind];
                  const allowed = canViewFile(user, f);
                  return (
                    <li key={index} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="font-medium text-brand-navy">
                          {def?.label ?? f.kind}
                          {f.slot > 0 && def?.repeatable ? ` #${f.slot}` : ""}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {f.name} · {f.mime} · {Math.max(1, Math.round(f.size / 1024)).toLocaleString("en-IN")} KB
                        </p>
                      </div>
                      {allowed ? (
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" asChild>
                            <a href={href(index, true)} target="_blank" rel="noopener noreferrer"><Eye /> View</a>
                          </Button>
                          <Button size="sm" variant="outline" asChild>
                            <a href={href(index, false)}><Download /> Download</a>
                          </Button>
                        </div>
                      ) : (
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3.5" /> Restricted for your role</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
