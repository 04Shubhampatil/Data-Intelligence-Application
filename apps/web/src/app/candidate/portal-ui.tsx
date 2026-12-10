import Link from "next/link";
import {
  ArrowRight, BadgeCheck, BriefcaseBusiness, CalendarDays, CircleX, Clock, FileText, Hourglass, Landmark,
  LogOut, MapPin, Star, type LucideIcon,
} from "lucide-react";
import { applicationDateTime } from "@/components/application-progress";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { STAGE_LABEL, type PortalApplication, type PortalStage } from "@/server/services/candidate-portal.service";
import { candidateLogout } from "./actions";

/** Page title, a one-line summary and the sign-out button. */
export function PortalHeader({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold tracking-tight text-brand-navy sm:text-4xl">{title}</h1>
        <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground sm:text-base">
          <FileText className="size-5 shrink-0" aria-hidden /> {description}
        </p>
      </div>
      <form action={candidateLogout}>
        <Button variant="outline" type="submit" className="h-10 rounded-xl bg-card px-4 shadow-sm"><LogOut /> Sign out</Button>
      </form>
    </div>
  );
}

const TONE: Record<PortalStage, string> = {
  NOT_STARTED: "bg-primary/10 text-primary",
  IN_PROGRESS: "bg-warning/15 text-amber-800",
  READY: "bg-primary/10 text-primary",
  PENDING: "bg-brand-blue/10 text-brand-blue",
  UNDER_REVIEW: "bg-brand-blue/10 text-brand-blue",
  SHORTLISTED: "bg-violet-100 text-violet-800",
  SELECTED: "bg-success/10 text-success",
  REJECTED: "bg-destructive/10 text-destructive",
  INVITATION_CLOSED: "bg-destructive/10 text-destructive",
};

const STAGE_ICON: Record<PortalStage, LucideIcon> = {
  NOT_STARTED: Clock,
  IN_PROGRESS: Clock,
  READY: Clock,
  PENDING: Hourglass,
  UNDER_REVIEW: Hourglass,
  SHORTLISTED: Star,
  SELECTED: BadgeCheck,
  REJECTED: CircleX,
  INVITATION_CLOSED: CircleX,
};

export function StageBadge({ stage }: { stage: PortalStage }) {
  const Icon = STAGE_ICON[stage];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold", TONE[stage])}>
      <Icon className="size-4" aria-hidden /> {STAGE_LABEL[stage]}
    </span>
  );
}

/** One application: title, organisation, place, status, progress and the next action. Lays itself out by its own width. */
export function ApplicationCard({ app }: { app: PortalApplication }) {
  const org = [app.department, app.project, app.subProject].filter(Boolean).join(" · ");
  const percent = Math.min(100, Math.max(0, Math.round(app.percent)));
  return (
    <article className="@container rounded-2xl border bg-card shadow-sm">
      <div className="flex gap-5 p-4 @2xl:p-6">
        <div className="hidden shrink-0 @2xl:flex @2xl:items-start @2xl:border-r @2xl:pr-7">
          <span className="grid size-20 place-items-center rounded-2xl bg-primary/10 text-primary">
            <BriefcaseBusiness className="size-9" aria-hidden />
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-col-reverse items-start gap-2 @lg:flex-row @lg:justify-between @lg:gap-4">
            <div className="min-w-0 space-y-1.5">
              <h3 className="text-lg font-bold leading-snug text-brand-navy">{app.title}</h3>
              {org && (
                <p className="flex items-start gap-2 text-sm text-muted-foreground">
                  <Landmark className="mt-0.5 size-4 shrink-0" aria-hidden /> {org}
                </p>
              )}
              {app.location && (
                <p lang="mr" className="flex items-start gap-2 text-sm text-muted-foreground">
                  <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden /> {app.location}
                </p>
              )}
            </div>
            <StageBadge stage={app.stage} />
          </div>

          <div className="flex flex-col gap-2 @md:flex-row @md:items-center @md:gap-5">
            <span className="shrink-0 text-sm font-semibold text-brand-navy">Application progress</span>
            <div className="flex flex-1 items-center gap-4">
              <div
                role="progressbar" aria-label="Application completion"
                aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
                className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
              >
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
              </div>
              <span className="text-sm font-bold tabular-nums text-brand-navy">{percent}%</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <CalendarDays className="size-4 shrink-0" aria-hidden />
              {app.submittedAt ? `Submitted: ${applicationDateTime(app.submittedAt)}` : `Last saved: ${applicationDateTime(app.updatedAt)}`}
            </span>
            {app.action && (
              <Button
                variant={app.kind === "draft" ? "default" : "outline"} asChild
                className="h-10 rounded-xl px-5"
              >
                <Link href={app.action.href}>{app.action.label} <ArrowRight /></Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export function EmptyPanel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">{children}</div>;
}
