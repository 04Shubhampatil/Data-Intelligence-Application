import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma, type Prisma } from "@di/db";
import { ApplicationProgress, applicationDateTime } from "@/components/application-progress";
import {
  BarChart3, BriefcaseBusiness, CalendarDays, CircleCheck, Clock, Filter as FilterIcon, Landmark, LayoutGrid, MapPin,
  SearchX, Settings, UserCog, UserRound, Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { JOB, STATUS_LABEL, findPosition, type ApplicationStatus } from "@/lib/jobs";
import { draftProgress, applicationOrg, registrationLookup, linkedApplicationId } from "@/server/services/application-draft.service";
import { hrAssigneeSelect, hrJobAccessFilter, requireApplicationReviewer } from "@/server/services/hr-application-scope";
import { StatusActions } from "../status-actions";
import { ApplicationsHero, CardFact, IconSelect, IconTh, StatusPill } from "../applications-ui";

const PAGE_SIZE = 40;
const filters = {
  PENDING: "Pending review",
  SHORTLISTED: "Shortlisted",
  SELECTED: "Selected",
  REJECTED: "Rejected",
  INCOMPLETE: "Incomplete applications",
  ALL: "All submitted applications",
};
type Filter = keyof typeof filters;
const filterId = (value: string | string[] | undefined) => typeof value === "string" && /^[a-z0-9_-]{1,191}$/i.test(value) ? value : "";
const appColumns = { ...applicationOrg, district: { select: { name: true } }, hrAssignee: { select: hrAssigneeSelect } };

export const metadata = { title: "HR application review" };

export default async function HrApplicationsPage({ searchParams }: PageProps<"/applications/hr">) {
  const user = await requireApplicationReviewer();
  const admin = user.role === "SUPER_ADMIN";
  if (!admin && user.role !== "HR") redirect("/403");
  const sp = await searchParams;
  const status: Filter = typeof sp.status === "string" && Object.hasOwn(filters, sp.status) ? sp.status as Filter : "PENDING";
  const district = filterId(sp.district);
  const department = filterId(sp.department);
  const hr = admin ? filterId(sp.hr) : "";
  const page = typeof sp.page === "string" && /^\d{1,6}$/.test(sp.page) ? Math.max(1, Number(sp.page)) : 1;
  const drafts = status === "INCOMPLETE";
  const assignee = hr ? { hrAssigneeId: hr === "_unassigned" ? null : hr } : {};
  const districtFilter = district ? { districtId: district } : {};
  const options = await Promise.all([
    prisma.district.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.departmentHead.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    admin
      ? prisma.user.findMany({ where: { role: { name: "HR" } }, select: { ...hrAssigneeSelect, isActive: true }, orderBy: { username: "asc" } })
      : Promise.resolve(null),
  ]);

  const access = admin ? {} : await hrJobAccessFilter(user.id);
  const draftWhere: Prisma.CandidateRegistrationWhereInput = {
    ...registrationLookup, status: "PENDING", application: null,
    AND: [access, districtFilter, assignee, department ? { departmentHeadId: department } : {}],
  };
  const stages: Prisma.JobApplicationWhereInput["status"] = status === "PENDING"
    ? { in: ["PENDING", "UNDER_REVIEW", "SHORTLISTED"] }
    : status === "SHORTLISTED" || status === "SELECTED" || status === "REJECTED" ? status : undefined;
  const appWhere: Prisma.JobApplicationWhereInput = {
    status: stages,
    AND: [access, districtFilter, assignee, department ? { registration: { departmentHeadId: department } } : {}],
  };
  const count = drafts ? await prisma.candidateRegistration.count({ where: draftWhere }) : await prisma.jobApplication.count({ where: appWhere });
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const skip = (current - 1) * PAGE_SIZE;

  const items = drafts
    ? (await prisma.candidateRegistration.findMany({
      where: draftWhere, include: appColumns,
      orderBy: [{ lastActivityAt: "desc" }, { createdAt: "desc" }, { id: "desc" }], skip, take: PAGE_SIZE,
    })).map((row) => {
      const progress = draftProgress(row);
      return {
        id: linkedApplicationId(row.id), href: "/applications/drafts/" + row.id,
        name: row.fullName, mobile: row.mobile, job: row.designation?.name ?? JOB.title,
        department: row.departmentHead.name, district: row.district?.name ?? findPosition(row.positionSlug ?? "")?.district,
        date: row.createdAt, activity: row.lastActivityAt, assignee: row.hrAssignee, percent: progress.percent,
        status: !row.lastActivityAt ? "Not started" : progress.percent === 100 ? "Ready to submit" : progress.percent >= 75 ? "Almost completed" : "In progress",
        pending: progress.pending,
        rawStatus: null as ApplicationStatus | null,
      };
    })
    : (await prisma.jobApplication.findMany({
      where: appWhere,
      select: {
        id: true, fullName: true, mobile: true, positionSlug: true, status: true, createdAt: true, reviewedAt: true,
        district: appColumns.district, hrAssignee: appColumns.hrAssignee, registration: { select: applicationOrg },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: PAGE_SIZE,
    })).map((row) => ({
      id: row.id, href: "/applications/" + row.id, name: row.fullName, mobile: row.mobile,
      job: row.registration?.designation?.name ?? JOB.title, department: row.registration?.departmentHead.name,
      district: row.district?.name ?? findPosition(row.positionSlug)?.district, date: row.createdAt,
      activity: row.reviewedAt ?? row.createdAt, status: STATUS_LABEL[row.status], assignee: row.hrAssignee, percent: 100, pending: [],
      rawStatus: row.status as ApplicationStatus | null,
    }));

  function href(target: number) {
    const params = new URLSearchParams({ status, page: String(target) });
    if (district) params.set("district", district);
    if (department) params.set("department", department);
    if (hr) params.set("hr", hr);
    return "/applications/hr?" + params;
  }

  return (
    <>
      <ApplicationsHero
        title={admin ? "HR application review" : "Job Applications"}
        description={admin ? "Find applications, manage assignments, and review decisions." : "Review submitted applications and track incomplete forms across all districts."}
        actions={admin && (
          <Button asChild variant="outline" className="rounded-xl bg-card shadow-sm">
            <Link href="/applications"><BriefcaseBusiness /> Job applications</Link>
          </Button>
        )}
      />
      <div className="mb-5 rounded-2xl bg-card p-5 shadow-card ring-1 ring-border/70">
        <form className={options[2]
          ? "grid items-end gap-4 sm:grid-cols-2 2xl:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
          : "grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(3,minmax(0,1fr))_auto]"}
        >
          <IconSelect icon={LayoutGrid} label="Status" name="status" value={status} options={Object.entries(filters).map(([id, name]) => ({ id, name }))} />
          {options[2] && (
            <IconSelect icon={Users} label="HR user" name="hr" value={hr} options={[
              { id: "", name: "All HR users" }, { id: "_unassigned", name: "Unassigned" },
              ...options[2].map((u) => ({ id: u.id, name: (u.name ?? u.username) + (u.isActive ? "" : " (disabled)") })),
            ]} />
          )}
          <IconSelect icon={MapPin} label="District" name="district" value={district} options={[{ id: "", name: "All districts" }, ...options[0]]} />
          <IconSelect icon={Landmark} label="Department" name="department" value={department} options={[{ id: "", name: "All departments" }, ...options[1]]} />
          <Button type="submit" className="h-12 w-full rounded-xl px-6 sm:col-span-2 xl:col-span-1 xl:w-auto">
            <FilterIcon /> Apply filters
          </Button>
        </form>
      </div>
      <div className="overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-border/70">
        {!items.length ? <EmptyState icon={SearchX} title="No applications match these filters" description="Change the status, district or department and apply the filters again." /> : <>
          {/* Below large screens: one card per application, actions at the bottom, nothing to scroll sideways. */}
          <ul role="list" className="divide-y lg:hidden">
            {items.map((item) => (
              <li key={item.id} className="space-y-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={item.href} className="text-base font-semibold text-primary hover:underline">{item.name}</Link>
                    <p className="tabular-nums text-muted-foreground">{item.mobile}</p>
                    <p className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{item.id}</p>
                  </div>
                  <StatusPill tone={item.rawStatus}>{item.status}</StatusPill>
                </div>
                <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
                  <CardFact icon={BriefcaseBusiness} label="Job position">
                    {item.job}{item.department && <span className="block text-xs font-normal text-muted-foreground">{item.department}</span>}
                  </CardFact>
                  <CardFact icon={MapPin} label="District"><span className="uppercase">{item.district ?? "—"}</span></CardFact>
                  <CardFact icon={CalendarDays} label="Application date">{applicationDateTime(item.date)}</CardFact>
                  <CardFact icon={Clock} label="Last activity">{applicationDateTime(item.activity)}</CardFact>
                  {admin && <CardFact icon={UserCog} label="Assigned HR">{item.assignee?.name ?? item.assignee?.username ?? "Unassigned"}</CardFact>}
                </dl>
                <div>
                  <p className="mb-1.5 text-xs font-medium text-muted-foreground">Form completion</p>
                  <ApplicationProgress percent={item.percent} />
                  {item.pending.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Pending · {item.pending.join(", ")}</p>}
                  {drafts && <p className="mt-1 text-xs text-muted-foreground">Awaiting submission</p>}
                </div>
                {!drafts && item.rawStatus && <div className="border-t pt-4 sm:max-w-sm"><StatusActions id={item.id} status={item.rawStatus} hr={!admin} /></div>}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[1180px] text-sm">
              <thead>
                <tr className="border-b bg-muted text-left">
                  <IconTh icon={UserRound} className="min-w-52">Candidate / Mobile / ID</IconTh>
                  <IconTh icon={BriefcaseBusiness} className="min-w-44">Job position /<br />Department</IconTh>
                  <IconTh icon={MapPin}>District</IconTh>
                  <IconTh icon={CalendarDays}>Application<br />date</IconTh>
                  <IconTh icon={CircleCheck} className="min-w-44">Form completion</IconTh>
                  <IconTh icon={BarChart3}>Status</IconTh>
                  <IconTh icon={Clock}>Last activity</IconTh>
                  {admin && <IconTh icon={UserCog}>Assigned HR</IconTh>}
                  {!drafts && <IconTh icon={Settings} className="sticky right-0 z-10 shadow-[-8px_0_12px_-10px_rgb(0_0_0/0.25)] w-80 min-w-80 bg-muted text-right">Action</IconTh>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((item) => <tr key={item.id} className="align-top [&>td]:border-r [&>td:last-child]:border-r-0 [&>td]:py-5">
                  <td className="px-4 py-3">
                    <Link href={item.href} className="text-base font-semibold text-primary hover:underline">{item.name}</Link>
                    <p className="tabular-nums text-muted-foreground">{item.mobile}</p>
                    <p className="font-mono text-xs text-muted-foreground">{item.id}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-brand-navy">{item.job}</p>
                    {item.department && <p className="text-xs text-muted-foreground">{item.department}</p>}
                  </td>
                  <td className="px-4 py-3 font-medium uppercase text-brand-navy">{item.district ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{applicationDateTime(item.date)}</td>
                  <td className="min-w-40 px-4 py-3">
                    <ApplicationProgress percent={item.percent} />
                    {item.pending.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Pending · {item.pending.join(", ")}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill tone={item.rawStatus}>{item.status}</StatusPill>
                    {drafts && <p className="mt-1.5 text-xs text-muted-foreground">Awaiting submission</p>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{applicationDateTime(item.activity)}</td>
                  {admin && <td className="px-4 py-3 text-xs">{item.assignee?.name ?? item.assignee?.username ?? "Unassigned"}</td>}
                  {!drafts && <td className="sticky right-0 z-10 shadow-[-8px_0_12px_-10px_rgb(0_0_0/0.25)] w-80 min-w-80 bg-card px-4 py-3">{item.rawStatus && <StatusActions id={item.id} status={item.rawStatus} hr={!admin} />}</td>}
                </tr>)}
              </tbody>
            </table>
          </div>
        </>}
        {totalPages > 1 && <nav aria-label="Application pages" className="flex items-center justify-end gap-3 border-t px-4 py-3 text-sm">
          {current > 1 && <Button asChild variant="outline" size="sm"><Link href={href(current - 1)}>Previous</Link></Button>}
          <span>Page {current} of {totalPages}</span>
          {current < totalPages && <Button asChild variant="outline" size="sm"><Link href={href(current + 1)}>Next</Link></Button>}
        </nav>}
      </div>
    </>
  );
}

