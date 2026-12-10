import type { Metadata } from "next";
import { placeLabel } from "@/lib/marathi-english";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Building2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmployeeWizard } from "@/app/(dashboard)/candidates/new/employee-wizard";
import type { OrgTree } from "@/server/services/onboarding.service";
import { findPosition, JOB, positionLabel } from "@/lib/jobs";
import { LEVEL_LABEL, openOffice } from "@/lib/jobs-offices";
import { isJobOfficeAvailable } from "@/server/services/job-vacancy.service";
import { PublicShell } from "../../public-shell";
import { applyAction } from "./actions";
import { candidateSession } from "@/server/auth/candidate-session";

export async function generateMetadata({ params }: PageProps<"/jobs/[slug]/apply">): Promise<Metadata> {
  const p = findPosition((await params).slug);
  return { title: p ? `Apply · ${positionLabel(p)}` : "Apply" };
}

// The public form never receives the staff lookups (departments, projects, designations).
const NO_ORG: OrgTree = { heads: [], projects: {}, subProjects: {}, designations: {}, allProjects: [], allDesignations: [], districts: [] };

/**
 * Public application form for one dispensary (?office=<id>): the same 10-step form staff use, with the post,
 * district, taluka and dispensary fixed. Without an open dispensary the visitor goes back to pick district and taluka.
 */
export default async function ApplyPage({ params, searchParams }: PageProps<"/jobs/[slug]/apply">) {
  const position = findPosition((await params).slug);
  if (!position) notFound();
  const officeId = (await searchParams).office;
  const office = openOffice(position, typeof officeId === "string" ? officeId : undefined);
  if (!office) redirect(`/jobs?district=${position.slug}`);
  const session = await candidateSession();
  if (!(await isJobOfficeAvailable(office.id))) {
    return (
      <PublicShell>
        <div className="space-y-4 rounded-xl border bg-card p-6 text-center">
          <p className="text-lg font-semibold text-destructive">Filled — this position is no longer accepting applications.</p>
          <Button variant="outline" asChild><Link href={`/jobs?district=${position.slug}`}>Choose another position</Link></Button>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell wide>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-primary">Apply for job</p>
          <h1 className="text-2xl font-bold tracking-tight text-brand-navy">{JOB.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Building2 className="size-3.5" /> {placeLabel(office.name)} · {LEVEL_LABEL[office.level]}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" /> {placeLabel(office.taluka)} taluka, {position.district}
            </span>
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href={`/jobs?district=${position.slug}&taluka=${encodeURIComponent(office.taluka)}`}>
            <ArrowLeft /> Back to positions
          </Link>
        </Button>
      </div>

      <EmployeeWizard
        org={NO_ORG}
        application={{ slug: position.slug, post: positionLabel(position), district: position.district, taluka: office.taluka, officeId: office.id, office: office.name, mobile: session?.mobile, action: applyAction }}
      />
    </PublicShell>
  );
}
