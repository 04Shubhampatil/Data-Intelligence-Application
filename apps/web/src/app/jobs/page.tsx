import type { Metadata } from "next";
import { CalendarCheck, Info, MapPin, ShieldCheck } from "lucide-react";
import { JOB, JOB_POSITIONS, findPosition } from "@/lib/jobs";
import { officesIn, withVacancyClaims } from "@/lib/jobs-offices";
import { getJobVacancySnapshot } from "@/server/services/job-vacancy.service";
import { LocationPicker } from "./location-picker";
import { Positions, TalukaPositions } from "./positions";
import { PublicShell } from "./public-shell";

export const metadata: Metadata = { title: "Jobs", description: `${JOB.title} — open positions by district` };

/**
 * Public jobs page (no sign-in). The visitor picks a district (?district=<post slug>) to see its talukas with open
 * positions, then a taluka (&taluka=<taluka>) to see the vacant dispensaries there, each with Apply.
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
      <div className="space-y-6">
        <section className="space-y-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
            <span className="size-2 rounded-full bg-primary" /> {JOB.engagement}
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-brand-navy">
            {JOB.title} <span lang="mr" className="block text-xl font-semibold text-brand-navy/80 sm:inline">- {JOB.titleMr}</span>
          </h1>
          <p className="max-w-3xl text-muted-foreground">
            {JOB.employer}. Select your district and taluka to see the open positions near you, then press Apply to fill in the application form.
          </p>
        </section>

        <section className="grid gap-6 rounded-2xl border bg-card p-6 shadow-sm md:grid-cols-[1fr_auto_16rem]">
          <div className="flex gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><ShieldCheck className="size-7" /></span>
            <div>
              <h2 className="text-lg font-semibold text-brand-navy">Eligibility criteria</h2>
              <p className="text-sm text-muted-foreground">Minimum qualification for this post</p>
              <ul className="mt-3 space-y-2.5 text-sm">
                {JOB.qualifications.map((q, i) => (
                  <li key={q} className="flex gap-2.5">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                    <span>
                      {q}
                      <span lang="mr" className="block text-muted-foreground">{JOB.qualificationsMr[i]}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div aria-hidden className="hidden w-px bg-border md:block" />
          <div className="flex gap-3 border-t pt-5 md:border-t-0 md:pt-0">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><CalendarCheck className="size-5" /></span>
            <div>
              <h3 className="font-semibold text-brand-navy">Important note</h3>
              <p className="mt-1 text-xs text-muted-foreground">Make sure you meet all the eligibility criteria before applying for this position. Applying is free.</p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border bg-card p-6 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-brand-navy">
            <MapPin className="size-5 text-primary" /> Select location
            <span lang="mr" className="text-sm font-normal text-muted-foreground">· तुमचा जिल्हा आणि तालुका निवडा</span>
          </h2>
          <LocationPicker key={`${position?.slug ?? ""}|${taluka ?? ""}`} districts={districts} talukas={talukas} district={position?.slug} taluka={taluka} />
        </section>

        {position && taluka ? (
          <Positions position={position} taluka={taluka} offices={offices} />
        ) : position ? (
          <TalukaPositions position={position} talukas={talukas[position.slug] ?? []} />
        ) : (
          <p lang="mr" className="rounded-2xl border border-dashed bg-card px-4 py-10 text-center text-muted-foreground">
            कृपया आपला जिल्हा निवडा. <span lang="en" className="block text-sm">Choose your district to see the open positions.</span>
          </p>
        )}

        <p className="flex items-start gap-3 rounded-xl bg-primary/5 px-4 py-3 text-xs text-muted-foreground">
          <Info className="mt-px size-4 shrink-0 text-primary" />
          <span>
            If you face any issues, please contact the concerned department. Source: {JOB.source}. A position is open where the letter
            reports no Group D employee working at the dispensary.
          </span>
        </p>
      </div>
    </PublicShell>
  );
}
