import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, Eye, FileText, Lock } from "lucide-react";
import { DOCUMENT_DEFS } from "@di/core";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/server/auth/session";
import { canViewFile, filesOf, getApplication, referenceOf } from "@/server/services/job-application.service";
import { formatDateTime } from "@/lib/format";
import { withBase } from "@/lib/base-path";
import { findPosition, JOB, STATUS_LABEL } from "@/lib/jobs";
import { StatusActions } from "../status-actions";

export const metadata: Metadata = { title: "Job application" };

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm font-medium">{value}</dd>
    </div>
  );
}

/** One application: who applied, for which post, and every attached file. The full answers are in the form PDF. */
export default async function ApplicationPage({ params }: PageProps<"/applications/[id]">) {
  const user = await requireUser("candidates:create");
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/.test(id)) notFound();
  const app = await getApplication(id, user);
  if (!app) notFound();

  const position = findPosition(app.positionSlug);
  // The generated form first (it holds every answer), then the uploads in the order they were given.
  const files = filesOf(app)
    .map((f, index) => ({ f, index }))
    .sort((a, b) => Number(b.f.kind === "ONBOARDING_FORM") - Number(a.f.kind === "ONBOARDING_FORM"));
  const href = (index: number, inline: boolean) => withBase(`/api/applications/${app.id}/files/${index}${inline ? "?inline=1" : ""}`);

  return (
    <>
      <PageHeader
        title={app.fullName}
        description={`Application ${referenceOf(app.id)} · received ${formatDateTime(app.createdAt)}`}
        actions={
          <Button variant="outline" asChild>
            <Link href={`/applications?status=${app.status}`}>
              <ArrowLeft /> Job applications
            </Link>
          </Button>
        }
      />

      <div className="space-y-6">
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Application</CardTitle>
              <CardDescription>Applicants are not employees; this record stays out of Resource Records.</CardDescription>
            </div>
            <Badge className="border-0 bg-accent text-brand-navy">{STATUS_LABEL[app.status]}</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Post" value={JOB.title} />
              <Field label="District" value={position?.district ?? app.district?.name ?? "—"} />
              <Field label="Mobile" value={<span className="tabular-nums">{app.mobile}</span>} />
              <Field label="Taluka" value={<span lang="mr">{app.taluka ?? "—"}</span>} />
              <Field label="Dispensary" value={<span lang="mr">{app.office ?? "—"}</span>} />
              {app.reviewedAt && <Field label="Last decision" value={formatDateTime(app.reviewedAt)} />}
              {app.reviewNote && <Field label="Note" value={app.reviewNote} />}
            </dl>
            <div className="border-t pt-4">
              <StatusActions id={app.id} status={app.status} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileText className="size-4" /> Form and documents</CardTitle>
            <CardDescription>
              The onboarding form holds every answer and the signed declarations. Files are stored encrypted; each view and download is logged.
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
                        <p className="font-medium">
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
