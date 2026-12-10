import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, Building2, CircleX, MapPin, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { JOB, type JobPosition } from "@/lib/jobs";
import { LEVEL_LABEL, type Office, type TalukaOption } from "@/lib/jobs-offices";
import { placeLabel } from "@/lib/marathi-english";

function Heading({ title, total }: { title: React.ReactNode; total: number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="positions-heading" className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-brand-navy">
        <BriefcaseBusiness className="size-5 shrink-0 text-primary" /> {title}
      </h2>
      <span aria-live="polite" className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
        Total positions: {total.toLocaleString("en-IN")}
      </span>
    </div>
  );
}

function PositionCard({ name, badge, district, taluka, href, cta }: {
  name: string; badge?: string; district: string; taluka: string; href: string; cta: string;
}) {
  return (
    <li className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Building2 className="size-4" /></span>
          <h3 className="truncate text-lg font-bold text-brand-navy">{name}</h3>
        </div>
        {badge && <span className="shrink-0 rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-semibold text-success">{badge}</span>}
      </div>
      <dl className="space-y-1 text-sm text-muted-foreground">
        <div className="flex items-center gap-2"><MapPin className="size-3.5 shrink-0" /><dt>District:</dt><dd className="text-foreground">{district}</dd></div>
        <div className="flex items-center gap-2"><UserRound className="size-3.5 shrink-0" /><dt>Taluka:</dt><dd className="text-foreground">{taluka}</dd></div>
      </dl>
      <Button asChild className="mt-auto w-full">
        <Link href={href} scroll={cta !== "Apply"}>{cta} <ArrowRight /></Link>
      </Button>
    </li>
  );
}

/** District chosen, no taluka yet: one card per taluka that still has open positions. */
export function TalukaPositions({ position, talukas }: { position: JobPosition; talukas: TalukaOption[] }) {
  const open = talukas.filter((t) => t.vacant > 0).sort((a, b) => b.vacant - a.vacant);
  const total = open.reduce((sum, t) => sum + t.vacant, 0);
  return (
    <section id="positions" aria-labelledby="positions-heading" className="scroll-mt-6 space-y-4">
      <Heading title={<>{JOB.title} – open positions in {position.district}</>} total={total} />
      {open.length ? (
        <ul role="list" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {open.map((t) => (
            <PositionCard
              key={t.name} name={placeLabel(t.name)} district={position.district} taluka={placeLabel(t.name)}
              href={`/jobs?district=${position.slug}&taluka=${encodeURIComponent(t.name)}#positions`} cta="View positions"
            />
          ))}
        </ul>
      ) : (
        <Filled where={position.district} />
      )}
    </section>
  );
}

/** District and taluka chosen: one card per vacant dispensary, each with Apply. */
export function Positions({ position, taluka, offices }: { position: JobPosition; taluka: string; offices: Office[] }) {
  const open = offices.filter((o) => o.vacant);
  return (
    <section id="positions" aria-labelledby="positions-heading" className="scroll-mt-6 space-y-4">
      <Heading title={<>{JOB.title} – open positions in {placeLabel(taluka)} taluka, {position.district}</>} total={open.length} />
      {open.length ? (
        <ul role="list" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {open.map((o) => (
            <PositionCard
              key={o.id} name={placeLabel(o.name)} badge={LEVEL_LABEL[o.level].replace(" dispensary", "")} district={position.district} taluka={placeLabel(taluka)}
              href={`/jobs/${position.slug}/apply?office=${o.id}`} cta="Apply"
            />
          ))}
        </ul>
      ) : (
        <Filled where={`${placeLabel(taluka)} taluka`} />
      )}
    </section>
  );
}

function Filled({ where }: { where: string }) {
  return (
    <div className="rounded-2xl border bg-card py-10 text-center">
      <p className="flex items-center justify-center gap-2 font-medium"><CircleX className="size-4 text-destructive" /> Filled — there is no vacancy in {where} right now.</p>
      <p className="mt-1 text-sm text-muted-foreground">Please choose another location above.</p>
    </div>
  );
}
