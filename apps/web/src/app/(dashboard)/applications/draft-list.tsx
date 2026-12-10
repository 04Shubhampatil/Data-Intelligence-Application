import Link from "next/link";
import { prisma } from "@di/db";
import { ApplicationProgress, applicationDateTime } from "@/components/application-progress";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { JOB } from "@/lib/jobs";
import { draftStatus } from "@/lib/validation/application-progress";
import type { CurrentUser } from "@/server/auth/session";
import { adminRegistrationScope, applicationOrg, draftProgress, linkedApplicationId, registrationLookup } from "@/server/services/application-draft.service";

const pageSize = 50;

const draftWhere = (user: CurrentUser) => ({
  ...adminRegistrationScope(user), ...registrationLookup,
  status: { in: ["PENDING", "REJECTED"] as ("PENDING" | "REJECTED")[] }, application: null,
});

/** Generated applications that have not been submitted yet, as listed under the Drafts tab. */
export const countDrafts = (user: CurrentUser) => prisma.candidateRegistration.count({ where: draftWhere(user) });

export async function DraftList({ user, page }: { user: CurrentUser; page: number }) {
  const where = draftWhere(user);
  const count = await prisma.candidateRegistration.count({ where });
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const current = Math.min(page, pages);
  const rows = await prisma.candidateRegistration.findMany({
    where, include: applicationOrg, orderBy: [{ lastActivityAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    skip: (current - 1) * pageSize, take: pageSize,
  });
  return (
    <Card className="overflow-hidden py-0">
      {!rows.length ? <p className="p-6 text-sm text-muted-foreground">No generated applications are awaiting submission.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="border-b bg-muted/40 text-sm text-brand-navy">
              <tr>{["Candidate", "Job / Department", "Progress", "Completed sections", "Pending sections", "Last activity", "Status"].map((label) => <th key={label} scope="col" className="px-4 py-4 font-semibold">{label}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => {
                const { percent, completed, pending } = draftProgress(row);
                return (
                  <tr key={row.id} className="align-top">
                    <td className="px-4 py-3">
                      <Link className="font-medium text-primary hover:underline" href={"/applications/drafts/" + row.id}>{row.fullName}</Link>
                      <div className="text-xs text-muted-foreground">{row.mobile}</div>
                      <div className="font-mono text-xs text-muted-foreground">{linkedApplicationId(row.id)}</div>
                    </td>
                    <td className="px-4 py-3">{row.designation?.name ?? JOB.title}<div className="text-xs text-muted-foreground">{row.departmentHead.name}</div></td>
                    <td className="px-4 py-3"><ApplicationProgress percent={percent} /></td>
                    <td className="px-4 py-3 text-xs">{completed.join(", ") || "—"}</td>
                    <td className="px-4 py-3 text-xs">{pending.join(", ") || "—"}</td>
                    <td className="px-4 py-3 text-xs">{applicationDateTime(row.lastActivityAt)}</td>
                    <td className="px-4 py-3 text-xs">{row.status === "REJECTED" ? "Rejected" : draftStatus(percent, row.lastActivityAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Draft application pages" className="flex items-center justify-end gap-3 border-t px-4 py-3 text-sm">
          {current > 1 && <Button asChild variant="outline" size="sm"><Link href={"/applications?status=DRAFTS&page=" + (current - 1)}>Previous</Link></Button>}
          <span>Page {current} of {pages}</span>
          {current < pages && <Button asChild variant="outline" size="sm"><Link href={"/applications?status=DRAFTS&page=" + (current + 1)}>Next</Link></Button>}
        </nav>
      )}
    </Card>
  );
}
