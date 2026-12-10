import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Inbox, UserPlus, X } from "lucide-react";
import { prisma } from "@di/db";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/empty-state";
import { requireUser } from "@/server/auth/session";
import { formatDateTime } from "@/lib/format";
import { REGISTRATIONS_PAGE_ENABLED } from "@/lib/rbac";
import { notFound } from "next/navigation";
import { rejectRegistrationAction } from "./actions";

export const metadata: Metadata = { title: "Registrations" };

const TABS = [
  { key: "PENDING", label: "Pending" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
] as const;
type Status = (typeof TABS)[number]["key"];

export default async function RegistrationsPage({ searchParams }: PageProps<"/registrations">) {
  await requireUser("candidates:create");
  if (!REGISTRATIONS_PAGE_ENABLED) notFound();
  const sp = await searchParams;
  const status: Status = TABS.some((t) => t.key === sp.status) ? (sp.status as Status) : "PENDING";

  const [rows, counts] = await Promise.all([
    prisma.candidateRegistration.findMany({
      where: { status },
      orderBy: { createdAt: status === "PENDING" ? "asc" : "desc" },
      take: 200,
      include: { departmentHead: { select: { name: true } }, department: { select: { name: true } }, subProject: { select: { name: true } }, designation: { select: { name: true } } },
    }),
    prisma.candidateRegistration.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: Status) => counts.find((c) => c.status === s)?._count ?? 0;

  return (
    <>
      <PageHeader
        title="Registrations"
        description={
          <>
            Candidates who registered on the public page. Complete a registration to add the employee, or reject it.{" "}
            <Link href="/register" target="_blank" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              Open the registration page <ExternalLink className="size-3" />
            </Link>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Button key={t.key} variant={t.key === status ? "default" : "outline"} size="sm" asChild>
            <Link href={`/registrations?status=${t.key}`}>
              {t.label} <Badge variant="secondary" className="ml-1">{count(t.key)}</Badge>
            </Link>
          </Button>
        ))}
      </div>

      <Card className="overflow-hidden py-0">
        {rows.length === 0 ? (
          <EmptyState icon={Inbox} title={`No ${status.toLowerCase()} registrations`} description="New registrations from the public page appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b bg-muted/70 text-left text-xs font-semibold text-foreground">
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Department / Project</th>
                  <th className="px-4 py-3">Sub-project / Designation</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3 text-right">{status === "PENDING" ? "Action" : "Outcome"}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium">{r.fullName}</p>
                      <p className="text-xs tabular-nums text-muted-foreground">{r.mobile}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p>{r.departmentHead.name}</p>
                      <p className="text-xs text-muted-foreground">{r.department?.name ?? "—"}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p>{r.subProject?.name ?? "—"}</p>
                      <p className="text-xs text-muted-foreground">{r.designation?.name ?? "—"}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{formatDateTime(r.createdAt)}</td>
                    <td className="px-4 py-3">
                      {status === "PENDING" ? (
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button size="sm" asChild>
                            <Link href={`/candidates/new?registration=${r.id}`}>
                              <UserPlus /> Complete
                            </Link>
                          </Button>
                          <form action={rejectRegistrationAction} className="flex gap-2">
                            <input type="hidden" name="id" value={r.id} />
                            <input name="note" placeholder="Reason (optional)" maxLength={300} className="h-8 w-40 rounded-lg border bg-card px-2 text-xs" />
                            <Button size="sm" variant="outline" type="submit">
                              <X /> Reject
                            </Button>
                          </form>
                        </div>
                      ) : status === "APPROVED" && r.candidateId ? (
                        <div className="text-right">
                          <Link href={`/candidates/${r.candidateId}`} className="text-sm font-medium text-primary hover:underline">View employee</Link>
                          {r.reviewedAt && <p className="text-xs text-muted-foreground">{formatDateTime(r.reviewedAt)}</p>}
                        </div>
                      ) : (
                        <div className="text-right text-xs text-muted-foreground">
                          {r.reviewNote ?? "No reason given"}
                          {r.reviewedAt && <p>{formatDateTime(r.reviewedAt)}</p>}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
