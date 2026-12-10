import type { Metadata } from "next";
import Link from "next/link";
import {
  Building2, CalendarDays, Clock, ExternalLink, Inbox, ListChecks, MapPin, MessageSquareText, Paperclip,
  Settings, UserRound, Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { requireUser } from "@/server/auth/session";
import { filesOf, listApplications } from "@/server/services/job-application.service";
import { formatDateTime } from "@/lib/format";
import { APPLICATION_STATUSES, findPosition, JOB, STATUS_LABEL, type ApplicationStatus } from "@/lib/jobs";
import { cn } from "@/lib/utils";
import { StatusActions } from "./status-actions";
import { ApplicationProgress, applicationDateTime } from "@/components/application-progress";
import { REQUIRED_SECTIONS } from "@/lib/validation/application-progress";
import { countDrafts, DraftList } from "./draft-list";
import { ApplicationsHero, IconTh, StatusPill } from "./applications-ui";

export const metadata: Metadata = { title: "Job applications" };

/** Applications sent from the public jobs page. Applicants are not employees: nothing here appears in Resource Records. */
export default async function ApplicationsPage({ searchParams }: PageProps<"/applications">) {
  const user = await requireUser("candidates:create");
  const sp = await searchParams;
  const drafts = sp.status === "DRAFTS";
  const page = /^\d{1,6}$/.test(String(sp.page)) ? Math.max(1, Number(sp.page)) : 1;
  const status: ApplicationStatus = (APPLICATION_STATUSES as readonly string[]).includes(String(sp.status)) ? (sp.status as ApplicationStatus) : "PENDING";
  const [{ rows, counts }, draftCount] = await Promise.all([listApplications(user, status), countDrafts(user)]);
  const tabs = [
    { key: "DRAFTS", label: "In Progress", count: draftCount, active: drafts },
    ...APPLICATION_STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s], count: counts[s] ?? 0, active: !drafts && s === status })),
  ];

  return (
    <>
      <ApplicationsHero
        title="Job applications"
        actions={user.role === "SUPER_ADMIN" && (
          <Button asChild variant="outline" className="rounded-xl bg-card shadow-sm">
            <Link href="/applications/hr"><Users /> HR review and assignments</Link>
          </Button>
        )}
        description={
          <>
            Track candidate drafts and submitted job applications.{" "}
            <Link href="/jobs" target="_blank" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              Open the jobs page <ExternalLink className="size-4" />
            </Link>
          </>
        }
      />

      <nav aria-label="Application status" className="mb-5 flex flex-wrap gap-2 rounded-2xl bg-card p-3 shadow-card ring-1 ring-border/70">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={`/applications?status=${tab.key}`}
            aria-current={tab.active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-2.5 rounded-full px-4 py-2 text-sm font-medium transition-colors",
              tab.active ? "bg-primary text-primary-foreground shadow-sm" : "bg-muted/60 text-brand-navy hover:bg-muted",
            )}
          >
            {tab.label}
            <span className={cn(
              "grid min-w-6 place-items-center rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
              tab.active ? "bg-white text-primary" : "bg-card text-brand-navy",
            )}>
              {tab.count}
            </span>
          </Link>
        ))}
      </nav>

      {drafts ? <DraftList user={user} page={page} /> : <div className="overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-border/70">
        {rows.length === 0 ? (
          <EmptyState icon={Inbox} title={`No ${STATUS_LABEL[status].toLowerCase()} applications`} description="Applications from the jobs page appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-sm">
              <thead>
                <tr className="border-b bg-muted text-left">
                  <IconTh icon={UserRound}>Applicant</IconTh>
                  <IconTh icon={MessageSquareText}>Post</IconTh>
                  <IconTh icon={Building2}>Taluka /<br />dispensary</IconTh>
                  <IconTh icon={CalendarDays}>Applied</IconTh>
                  <IconTh icon={ListChecks}>Progress and sections</IconTh>
                  <IconTh icon={Clock}>Last activity<br />/ Status</IconTh>
                  <IconTh icon={Settings} className="lg:sticky lg:right-0 lg:z-10 lg:shadow-[-8px_0_12px_-10px_rgb(0_0_0/0.25)] w-56 min-w-56 bg-muted text-right">Action</IconTh>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => {
                  const position = findPosition(r.positionSlug);
                  return (
                    <tr key={r.id} className="align-top [&>td]:border-r [&>td:last-child]:border-r-0">
                      <td className="px-4 py-5">
                        <Link href={`/applications/${r.id}`} className="text-base font-semibold text-primary hover:underline">{r.fullName}</Link>
                        <p className="tabular-nums text-muted-foreground">{r.mobile}</p>
                        <p className="font-mono text-xs text-muted-foreground">{r.id}</p>
                      </td>
                      <td className="px-4 py-5">
                        <p className="font-medium text-brand-navy">{r.registration?.designation?.name ?? JOB.title}</p>
                        {r.registration && <p className="text-xs text-muted-foreground">{r.registration.departmentHead.name}</p>}
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <MapPin className="size-3.5" aria-hidden /> {position?.district ?? r.district?.name ?? "—"} district
                        </p>
                      </td>
                      <td lang="mr" className="max-w-56 px-4 py-5 text-xs text-muted-foreground">
                        {r.taluka ? <><span className="block text-sm text-brand-navy">{r.office}</span>{r.taluka} taluka</> : "—"}
                      </td>
                      <td className="px-4 py-5 text-muted-foreground">
                        {formatDateTime(r.createdAt)}
                        <Link href={`/applications/${r.id}`} className="mt-2 flex items-center gap-1.5 font-medium text-primary hover:underline">
                          <Paperclip className="size-4" /> {filesOf(r).length} files
                        </Link>
                      </td>
                      <td className="min-w-56 px-4 py-5">
                        <ApplicationProgress percent={100} />
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{REQUIRED_SECTIONS.join(", ")}</p>
                        <p className="mt-1 text-xs text-muted-foreground">Pending sections · None</p>
                      </td>
                      <td className="px-4 py-5">
                        <StatusPill tone={r.status}>{STATUS_LABEL[r.status]}</StatusPill>
                        <p className="mt-2 text-muted-foreground">{applicationDateTime(r.reviewedAt ?? r.createdAt)}</p>
                      </td>
                      <td className="lg:sticky lg:right-0 lg:z-10 lg:shadow-[-8px_0_12px_-10px_rgb(0_0_0/0.25)] w-56 min-w-56 bg-card px-4 py-5">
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
      </div>}
    </>
  );
}
