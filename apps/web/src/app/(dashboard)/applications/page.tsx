import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Inbox, Paperclip } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/empty-state";
import { requireUser } from "@/server/auth/session";
import { filesOf, listApplications, referenceOf } from "@/server/services/job-application.service";
import { formatDateTime } from "@/lib/format";
import { APPLICATION_STATUSES, findPosition, JOB, STATUS_LABEL, type ApplicationStatus } from "@/lib/jobs";
import { StatusActions } from "./status-actions";

export const metadata: Metadata = { title: "Job applications" };

/** Applications sent from the public jobs page. Applicants are not employees: nothing here appears in Resource Records. */
export default async function ApplicationsPage({ searchParams }: PageProps<"/applications">) {
  const user = await requireUser("candidates:create");
  const sp = await searchParams;
  const status: ApplicationStatus = (APPLICATION_STATUSES as readonly string[]).includes(String(sp.status)) ? (sp.status as ApplicationStatus) : "PENDING";
  const { rows, counts } = await listApplications(user, status);

  return (
    <>
      <PageHeader
        title="Job applications"
        description={
          <>
            Applications received from the public jobs page.{" "}
            <Link href="/jobs" target="_blank" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              Open the jobs page <ExternalLink className="size-3" />
            </Link>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {APPLICATION_STATUSES.map((s) => (
          <Button key={s} variant={s === status ? "default" : "outline"} size="sm" asChild>
            <Link href={`/applications?status=${s}`}>
              {STATUS_LABEL[s]} <Badge variant="secondary" className="ml-1">{counts[s] ?? 0}</Badge>
            </Link>
          </Button>
        ))}
      </div>

      <Card className="overflow-hidden py-0">
        {rows.length === 0 ? (
          <EmptyState icon={Inbox} title={`No ${STATUS_LABEL[status].toLowerCase()} applications`} description="Applications from the jobs page appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-sm">
              <thead>
                <tr className="border-b bg-muted/70 text-left text-xs font-semibold text-foreground">
                  <th className="px-4 py-3">Applicant</th>
                  <th className="px-4 py-3">Post</th>
                  <th className="px-4 py-3">Taluka / dispensary</th>
                  <th className="px-4 py-3">Applied</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => {
                  const position = findPosition(r.positionSlug);
                  return (
                    <tr key={r.id} className="align-top">
                      <td className="px-4 py-3">
                        <Link href={`/applications/${r.id}`} className="font-medium text-primary hover:underline">{r.fullName}</Link>
                        <p className="text-xs tabular-nums text-muted-foreground">{r.mobile} · {referenceOf(r.id)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p>{JOB.title}</p>
                        <p className="text-xs text-muted-foreground">{position?.district ?? r.district?.name ?? "—"} district</p>
                      </td>
                      <td lang="mr" className="max-w-56 px-4 py-3 text-xs text-muted-foreground">{r.taluka ? <><span className="block text-foreground">{r.office}</span>{r.taluka} taluka</> : "—"}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {formatDateTime(r.createdAt)}
                        <Link href={`/applications/${r.id}`} className="mt-1 flex items-center gap-1 text-primary hover:underline">
                          <Paperclip className="size-3" /> {filesOf(r).length} files
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <StatusActions id={r.id} status={r.status} />
                        {r.status === "REJECTED" && r.reviewNote && <p className="mt-1 text-right text-xs text-muted-foreground">{r.reviewNote}</p>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
