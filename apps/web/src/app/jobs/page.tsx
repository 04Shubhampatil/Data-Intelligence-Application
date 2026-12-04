import type { Metadata } from "next";
import { GraduationCap, IndianRupee, MapPin, MapPinned, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { JOB, JOB_POSITIONS, JOB_TOTALS, findPosition, isOpen, vacancies } from "@/lib/jobs";
import { officesIn, TALUKA_OPTIONS } from "@/lib/jobs-offices";
import { LocationPicker } from "./location-picker";
import { Positions } from "./positions";
import { PublicShell } from "./public-shell";

export const metadata: Metadata = { title: "Jobs", description: `${JOB.title} — open positions by district` };

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/**
 * Public jobs page (no sign-in). Positions are not listed until the visitor picks a district and a taluka
 * (?district=<post slug>&taluka=<taluka>); then only the vacant dispensaries of that taluka are shown, each with Apply.
 */
export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const sp = await searchParams;
  const position = typeof sp.district === "string" ? findPosition(sp.district) : undefined;
  const taluka = position && typeof sp.taluka === "string" && TALUKA_OPTIONS[position.slug]?.some((t) => t.name === sp.taluka) ? sp.taluka : undefined;
  const districts = JOB_POSITIONS.map((p) => ({ slug: p.slug, district: p.district, districtMr: p.districtMr, vacant: vacancies(p) })).sort((a, b) => a.district.localeCompare(b.district));
  const total = JOB_TOTALS.state.vacant + JOB_TOTALS.local.vacant;
  const openDistricts = JOB_POSITIONS.filter(isOpen).length;
  const stats = [
    { icon: Users, label: "Vacancies", value: total.toLocaleString("en-IN"), hint: `${JOB_TOTALS.state.vacant} state-level · ${JOB_TOTALS.local.vacant.toLocaleString("en-IN")} local-level` },
    { icon: MapPinned, label: "Districts hiring", value: String(openDistricts), hint: `of ${JOB_POSITIONS.length} districts in Maharashtra` },
    { icon: IndianRupee, label: "Minimum monthly wage", value: `${inr(JOB.wages[2].minimum)} – ${inr(JOB.wages[0].minimum)}`, hint: "Depends on the wage zone of the posting" },
  ];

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

        <div className="grid gap-4 sm:grid-cols-3">
          {stats.map((s) => (
            <Card key={s.label}>
              <CardContent className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><s.icon className="size-5" /></span>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className="text-xl font-bold tabular-nums text-brand-navy">{s.value}</p>
                  <p className="text-xs text-muted-foreground">{s.hint}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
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
              <CardTitle className="flex items-center gap-2"><IndianRupee className="size-4" /> Wages</CardTitle>
              <CardDescription>Minimum wage per month for unskilled work, by wage zone (Labour Commissioner circular dated 05-08-2026).</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[360px] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th scope="col" className="py-1.5 pr-3 font-medium">Zone</th>
                      <th scope="col" className="py-1.5 pr-3 text-right font-medium">Basic</th>
                      <th scope="col" className="py-1.5 pr-3 text-right font-medium">Special allowance</th>
                      <th scope="col" className="py-1.5 text-right font-medium">Minimum wage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {JOB.wages.map((w) => (
                      <tr key={w.zone}>
                        <th scope="row" className="py-2 pr-3 text-left font-medium">{w.zone}</th>
                        <td className="py-2 pr-3 text-right tabular-nums">{inr(w.basic)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{inr(w.special)}</td>
                        <td className="py-2 text-right font-semibold tabular-nums">{inr(w.minimum)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">EPF, ESIC, bonus and house rent are added by the employer as per the rules.</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><MapPin className="size-4" /> Where do you want to work?</CardTitle>
            <CardDescription lang="mr" className="text-base font-medium text-foreground">कृपया आपला जिल्हा आणि तालुका निवडा.</CardDescription>
          </CardHeader>
          <CardContent>
            <LocationPicker key={`${position?.slug ?? ""}|${taluka ?? ""}`} districts={districts} talukas={TALUKA_OPTIONS} district={position?.slug} taluka={taluka} />
          </CardContent>
        </Card>

        {position && taluka ? (
          <Positions position={position} taluka={taluka} offices={officesIn(position.slug, taluka)} />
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
