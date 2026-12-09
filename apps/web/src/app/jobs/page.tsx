import type { Metadata } from "next";
import { GraduationCap, MapPin } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { JOB, JOB_POSITIONS, findPosition } from "@/lib/jobs";
import { officesIn, withVacancyClaims } from "@/lib/jobs-offices";
import { getJobVacancySnapshot } from "@/server/services/job-vacancy.service";
import { LocationPicker } from "./location-picker";
import { Positions } from "./positions";
import { PublicShell } from "./public-shell";

export const metadata: Metadata = { title: "Jobs", description: `${JOB.title} — open positions by district` };

/**
 * Public jobs page (no sign-in). Positions are not listed until the visitor picks a district and a taluka
 * (?district=<post slug>&taluka=<taluka>); then only the vacant dispensaries of that taluka are shown, each with Apply.
 */
export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const sp = await searchParams;
  const position = typeof sp.district === "string" ? findPosition(sp.district) : undefined;
  const vacancy = await getJobVacancySnapshot();
  const talukas = vacancy.talukas;
  const taluka = position && typeof sp.taluka === "string" && talukas[position.slug]?.some((t) => t.name === sp.taluka) ? sp.taluka : undefined;
  const districts = JOB_POSITIONS.map((p) => ({ slug: p.slug, district: p.district, districtMr: p.districtMr, vacant: vacancy.availableByPosition[p.slug] ?? 0 })).sort((a, b) => a.district.localeCompare(b.district));
  const offices = position && taluka
    ? withVacancyClaims(officesIn(position.slug, taluka), vacancy.claimedOfficeIds)
    : [];

  return (
    <PublicShell>
      <div className="space-y-8">
        <section className="space-y-2">
          <p className="text-sm font-medium text-primary">{JOB.engagement}</p>
          <h1 className="text-3xl font-bold tracking-tight text-brand-navy">
            {JOB.title} <span lang="mr" className="block text-xl font-semibold text-muted-foreground sm:inline">· {JOB.titleMr}</span>
          </h1>
          <p className="max-w-3xl text-muted-foreground">{JOB.employer}. Select your district and taluka to see the open positions near you, then press Apply to fill in the application form.</p>
        </section>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><GraduationCap className="size-4" /> Who can apply</CardTitle>
            <CardDescription>Minimum qualification for this post.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3 text-sm">
              {JOB.qualifications.map((q, i) => (
                <li key={q} className="flex gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                  <span>
                    {q}
                    <span lang="mr" className="block text-muted-foreground">{JOB.qualificationsMr[i]}</span>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><MapPin className="size-4" /> Where do you want to work?</CardTitle>
            <CardDescription lang="mr" className="text-base font-medium text-foreground">कृपया आपला जिल्हा आणि तालुका निवडा.</CardDescription>
          </CardHeader>
          <CardContent>
            <LocationPicker key={`${position?.slug ?? ""}|${taluka ?? ""}`} districts={districts} talukas={talukas} district={position?.slug} taluka={taluka} />
          </CardContent>
        </Card>

        {position && taluka ? (
          <Positions position={position} taluka={taluka} offices={offices} />
        ) : (
          <p lang="mr" className="rounded-xl border border-dashed bg-card px-4 py-8 text-center text-muted-foreground">
            कृपया आपला जिल्हा आणि तालुका निवडा.
          </p>
        )}

        <p className="text-xs text-muted-foreground">Source: {JOB.source}. A position is open where the letter reports no Group D employee working at the dispensary.</p>
      </div>
    </PublicShell>
  );
}
