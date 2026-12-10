import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Info } from "lucide-react";
import { PublicShell } from "@/app/jobs/public-shell";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { candidateSession } from "@/server/auth/candidate-session";
import {
  applicationStats, candidateApplications, STAGE_FILTERS, type PortalStage, type StageFilter,
} from "@/server/services/candidate-portal.service";
import { ApplicationCard, EmptyPanel, PortalHeader } from "../portal-ui";

export const metadata: Metadata = { title: "My Applications" };

const isFilter = (value: unknown): value is StageFilter => typeof value === "string" && value in STAGE_FILTERS;

/** Every application of the signed-in candidate, with status tabs (?status=incomplete|submitted|…). */
export default async function MyApplicationsPage({ searchParams }: PageProps<"/candidate/applications">) {
  const session = await candidateSession();
  if (!session) redirect("/candidate/login");
  const status = (await searchParams).status;
  const filter = isFilter(status) ? status : undefined;
  const apps = await candidateApplications(session.mobile);
  const stats = applicationStats(apps);
  const shown = filter ? apps.filter((a) => (STAGE_FILTERS[filter].stages as readonly PortalStage[]).includes(a.stage)) : apps;
  const tabs: { key?: StageFilter; label: string; count: number }[] = [
    { label: "All", count: stats.total },
    ...(Object.keys(STAGE_FILTERS) as StageFilter[]).map((key) => ({ key, label: STAGE_FILTERS[key].label, count: stats[key] })),
  ];

  return (
    <PublicShell wide portal>
      <PortalHeader
        title="My Applications"
        description={`${stats.applied} submitted · ${stats.incomplete} incomplete · mobile ending in ${session.mobile.slice(-4)}`}
      />

      <div className="space-y-6">
        <nav aria-label="Filter by status" className="flex flex-wrap gap-2.5 border-b pb-6">
          {tabs.map((tab) => {
            const active = tab.key === filter;
            return (
              <Link
                key={tab.label}
                href={tab.key ? `/candidate/applications?status=${tab.key}` : "/candidate/applications"}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2.5 rounded-full border px-5 py-2 text-sm font-medium shadow-sm transition-colors",
                  active ? "border-primary bg-primary text-primary-foreground" : "bg-card text-brand-navy hover:border-primary/40",
                )}
              >
                {tab.label}
                <span className={cn(
                  "grid min-w-6 place-items-center rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                  active ? "bg-white text-primary" : "bg-muted text-brand-navy",
                )}>
                  {tab.count}
                </span>
              </Link>
            );
          })}
        </nav>

        {shown.length ? (
          <div className="space-y-4">
            {shown.map((app) => <ApplicationCard key={app.id} app={app} />)}
          </div>
        ) : (
          <EmptyPanel>
            <p>{filter ? `No ${STAGE_FILTERS[filter].label.toLowerCase()} applications.` : "No applications are associated with this mobile number yet."}</p>
            <Button className="mt-4 rounded-xl" asChild><Link href="/jobs">Browse job openings <ArrowRight /></Link></Button>
          </EmptyPanel>
        )}

        <p className="flex items-center justify-center gap-2 pt-4 text-center text-sm text-muted-foreground">
          <Info className="size-5 shrink-0 text-primary" aria-hidden />
          Applying is free. Nobody is authorised to ask you for money for this application.
        </p>
      </div>
    </PublicShell>
  );
}
