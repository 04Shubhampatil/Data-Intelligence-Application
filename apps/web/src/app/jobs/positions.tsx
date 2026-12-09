import Link from "next/link";
import { ArrowRight, Building2, CircleCheck, CircleX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { JOB, type JobPosition } from "@/lib/jobs";
import { LEVEL_LABEL, LEVEL_LABEL_MR, type Office } from "@/lib/jobs-offices";

/**
 * Step two of the jobs page: the vacant posts in the chosen taluka. There is one post (Multipurpose Worker), so each
 * card is titled by its dispensary — that is what differs from card to card.
 */
export function Positions({ position, taluka, offices }: { position: JobPosition; taluka: string; offices: Office[] }) {
  const open = offices.filter((o) => o.vacant);
  const filled = offices.length - open.length;

  return (
    <section id="positions" aria-labelledby="positions-heading" className="scroll-mt-6 space-y-4">
      <div>
        <h2 id="positions-heading" className="text-xl font-bold tracking-tight text-brand-navy">
          {JOB.title} — open positions in <span lang="mr">{taluka}</span> taluka, {position.district}
        </h2>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {open.length} {open.length === 1 ? "position" : "positions"} open
          {filled > 0 && ` · ${filled} ${filled === 1 ? "position is" : "positions are"} filled`}
        </p>
      </div>

      {open.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <p className="flex items-center justify-center gap-2 font-medium"><CircleX className="size-4 text-destructive" /> Filled — there is no vacancy in <span lang="mr">{taluka}</span> taluka right now.</p>
            <p className="mt-1 text-sm text-muted-foreground">Please choose another taluka above.</p>
          </CardContent>
        </Card>
      ) : (
        <ul role="list" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {open.map((o) => (
            <li key={o.id}>
              <Card className="h-full">
                <CardContent className="flex h-full flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Building2 className="size-4" /></span>
                      <div className="min-w-0">
                        <h3 lang="mr" className="text-lg font-semibold leading-snug text-brand-navy">{o.name}</h3>
                        <p className="text-xs text-muted-foreground">
                          {LEVEL_LABEL[o.level]} · <span lang="mr">{LEVEL_LABEL_MR[o.level]}</span>
                        </p>
                      </div>
                    </div>
                    <Badge className="shrink-0 border-0 bg-success/10 text-success"><CircleCheck /> Open</Badge>
                  </div>
                  <dl className="grid gap-1 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                    <div className="flex gap-2"><dt className="w-16 shrink-0 text-muted-foreground">Post</dt><dd>{JOB.title}</dd></div>
                    <div className="flex gap-2"><dt className="w-16 shrink-0 text-muted-foreground">Place</dt><dd><span lang="mr">{taluka}</span> taluka, {position.district}</dd></div>
                  </dl>
                  <div className="mt-auto pt-1">
                    <Button asChild className="w-full">
                      <Link href={`/jobs/${position.slug}/apply?office=${o.id}`}>
                        Apply <ArrowRight />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
