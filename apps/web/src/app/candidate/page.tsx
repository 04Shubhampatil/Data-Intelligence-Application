import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight, Bell, BriefcaseBusiness, ChevronRight, CircleCheck, CircleX, FileText, FileUser, Headset, Info, LogOut,
  Megaphone, Rocket, Search, Smartphone, Sparkles, Trophy, type LucideIcon,
} from "lucide-react";
import { PublicShell } from "@/app/jobs/public-shell";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { candidateSession } from "@/server/auth/candidate-session";
import { applicationStats, candidateApplications } from "@/server/services/candidate-portal.service";
import { candidateLogout } from "./actions";
import { ApplicationCard } from "./portal-ui";

export const metadata: Metadata = { title: "Candidate dashboard" };

function StatCard({ label, value, icon: Icon, tone, href }: { label: string; value: number; icon: LucideIcon; tone: string; href: string }) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
    >
      <span className={cn("grid size-14 shrink-0 place-items-center rounded-full", tone)}><Icon className="size-6" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-2xl font-bold tabular-nums leading-tight text-brand-navy">{value}</span>
        <span className="block text-sm leading-snug text-muted-foreground">{label}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-brand-navy/70 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

/** Soft illustration for the empty state, drawn with icons so it follows the theme colours. */
function EmptyIllustration() {
  return (
    <div aria-hidden className="relative mx-auto h-36 w-72">
      <div className="absolute inset-x-6 bottom-0 h-10 rounded-[50%] bg-primary/10" />
      <Sparkles className="absolute left-10 top-6 size-4 text-primary/40" />
      <Sparkles className="absolute right-12 top-2 size-3 text-primary/40" />
      <div className="absolute left-1/2 top-3 grid h-28 w-24 -translate-x-1/2 place-items-center rounded-xl border-2 border-primary/20 bg-card shadow-sm">
        <FileUser className="size-12 text-primary/60" />
      </div>
      <span className="absolute left-[56%] top-14 grid size-14 place-items-center rounded-full bg-card">
        <Search className="size-12 text-brand-navy" strokeWidth={2.5} />
      </span>
    </div>
  );
}

/** Candidate home: statistics, unfinished and recent applications, and help. */
export default async function CandidateDashboardPage() {
  const session = await candidateSession();
  if (!session) redirect("/candidate/login");
  const apps = await candidateApplications(session.mobile);
  const stats = applicationStats(apps);
  const unfinished = apps.filter((a) => a.action && a.kind === "draft");
  const recent = apps.filter((a) => a.kind === "submitted").slice(0, 4);

  return (
    <PublicShell wide portal>
      <div className="space-y-7">
        <section className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl font-bold tracking-tight text-brand-navy">Welcome back</h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 text-lg font-semibold text-brand-navy">
              <Smartphone className="size-5" /> Signed in with
              <span className="font-medium text-muted-foreground">mobile ending in {session.mobile.slice(-4)}</span>
            </p>
            <span aria-hidden className="mt-2 block h-0.5 w-36 rounded-full bg-gradient-to-r from-primary to-transparent" />
            <p className="mt-3 max-w-xl text-muted-foreground">
              Your career journey matters to us. Explore opportunities, track your applications and stay updated.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild><Link href="/candidate/applications">My applications</Link></Button>
            <form action={candidateLogout}>
              <Button variant="outline" type="submit"><LogOut /> Sign out</Button>
            </form>
          </div>
        </section>

        <section aria-label="Application statistics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard label="Jobs applied" value={stats.applied} icon={BriefcaseBusiness} tone="bg-primary/10 text-primary" href="/candidate/applications" />
          <StatCard label="Applications in progress" value={stats.incomplete} icon={FileText} tone="bg-violet-100 text-violet-700" href="/candidate/applications?status=incomplete" />
          <StatCard label="Shortlisted" value={stats.shortlisted} icon={CircleCheck} tone="bg-success/10 text-success" href="/candidate/applications?status=shortlisted" />
          <StatCard label="Selected" value={stats.selected} icon={Trophy} tone="bg-amber-100 text-amber-700" href="/candidate/applications?status=selected" />
          <StatCard label="Rejected" value={stats.rejected} icon={CircleX} tone="bg-destructive/10 text-destructive" href="/candidate/applications?status=rejected" />
        </section>

        <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
          <section className="rounded-2xl border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-4">
              <span className="grid size-16 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Rocket className="size-7" /></span>
              <div>
                <h2 className="text-2xl font-bold text-brand-navy">Your career, our mission</h2>
                <p className="text-muted-foreground">
                  <strong className="font-semibold text-foreground">Be a part of a transparent</strong>, efficient and people-centric governance system.
                </p>
              </div>
            </div>

            {apps.length === 0 ? (
              <div className="py-6 text-center">
                <EmptyIllustration />
                <h3 className="mt-6 text-xl font-bold text-brand-navy">No job applications yet</h3>
                <p className="mt-1 text-muted-foreground">Explore our latest opportunities and take the next step in your career.</p>
                <Button size="lg" className="mt-5 h-12 rounded-full bg-brand-navy px-7 text-base hover:bg-brand-navy/90" asChild>
                  <Link href="/jobs"><Search /> Browse opportunities <ArrowRight /></Link>
                </Button>
              </div>
            ) : (
              <div className="mt-6 space-y-6">
                {unfinished.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-semibold text-brand-navy">Continue where you left off</h3>
                    <div className="grid gap-4 xl:grid-cols-2">{unfinished.map((app) => <ApplicationCard key={app.id} app={app} />)}</div>
                  </div>
                )}
                {recent.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-brand-navy">Recent applications</h3>
                      <Button variant="ghost" size="sm" asChild><Link href="/candidate/applications">View all <ArrowRight /></Link></Button>
                    </div>
                    <div className="grid gap-4 xl:grid-cols-2">{recent.map((app) => <ApplicationCard key={app.id} app={app} />)}</div>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary/5 px-4 py-3">
                  <p className="text-sm text-muted-foreground">Looking for another position? New posts open as vacancies are confirmed.</p>
                  <Button size="sm" asChild><Link href="/jobs"><Search /> Browse opportunities</Link></Button>
                </div>
              </div>
            )}
          </section>

          <aside className="space-y-6">
            <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-navy to-primary p-6 text-primary-foreground shadow-sm">
              <Megaphone aria-hidden className="absolute -right-3 top-6 size-24 -rotate-12 text-white/15" />
              <div className="relative flex gap-4">
                <Bell className="size-8 shrink-0" />
                <div>
                  <h2 className="text-xl font-bold">Stay connected</h2>
                  <p className="mt-1 text-sm text-white/80">See the latest job openings and career opportunities in every district.</p>
                  <Button variant="outline" className="mt-4 rounded-full border-white/80 bg-transparent text-white hover:bg-white/10 hover:text-white" asChild>
                    <Link href="/jobs"><BriefcaseBusiness /> View latest openings</Link>
                  </Button>
                </div>
              </div>
            </section>

            <section className="relative overflow-hidden rounded-2xl border bg-card p-6 shadow-sm">
              <Headset aria-hidden className="absolute -bottom-3 -right-3 size-28 text-primary/10" />
              <div className="relative flex gap-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-navy text-white"><Info className="size-5" /></span>
                <div>
                  <h2 className="text-xl font-bold text-brand-navy">Need help?</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    For questions about your application, contact the recruitment office of the district you applied in.
                  </p>
                  <p className="mt-3 text-xs font-medium text-destructive">Applying is free. Never pay anyone for a job or share your OTP.</p>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </PublicShell>
  );
}
