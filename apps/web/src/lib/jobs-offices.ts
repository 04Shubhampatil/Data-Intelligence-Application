/**
 * Every veterinary dispensary in the source letter, by district and taluka, with whether its Group D post is
 * vacant. Generated from the PDF by scripts/jobs-pdf/build.py into jobs-offices.json — do not edit by hand.
 * Server-side only (the list is ~180 KB): client components get just the taluka options.
 */
import data from "./jobs-offices.json";
import { JOB_POSITIONS, type JobPosition } from "./jobs";

/** [id, name, "S" state-level | "L" local-level, 1 vacant | 0 filled] */
type Row = [string, string, string, number];
const DATA = data as unknown as Record<string, Record<string, Row[]>>;

export type Office = {
  id: string;
  /** Village / place of the dispensary, in Marathi. */
  name: string;
  level: "state" | "local";
  vacant: boolean;
  positionSlug: string;
  taluka: string;
};
export type TalukaOption = { name: string; vacant: number; total: number };

const toOffice = (positionSlug: string, taluka: string, [id, name, kind, vacant]: Row): Office => ({
  id, name, level: kind === "S" ? "state" : "local", vacant: vacant === 1, positionSlug, taluka,
});

export const ALL_OFFICES: Office[] = Object.entries(DATA).flatMap(([slug, talukas]) =>
  Object.entries(talukas).flatMap(([taluka, rows]) => rows.map((r) => toOffice(slug, taluka, r))),
);
const BY_ID = new Map(ALL_OFFICES.map((o) => [o.id, o]));

export const findOffice = (id: string | undefined | null) => (id ? BY_ID.get(id) : undefined);

/** Applies successful-application claims without changing the source office data. */
export function withVacancyClaims(offices: Office[], claimedOfficeIds: ReadonlySet<string>): Office[] {
  return offices.map((office) => ({
    ...office,
    vacant: office.vacant && !claimedOfficeIds.has(office.id),
  }));
}

/** Talukas of each district, alphabetical (Marathi), with vacancy counts — small enough to send to the browser. */
export const TALUKA_OPTIONS: Record<string, TalukaOption[]> = Object.fromEntries(
  JOB_POSITIONS.map((p) => [
    p.slug,
    Object.entries(DATA[p.slug] ?? {})
      .map(([name, rows]) => ({ name, vacant: rows.filter((r) => r[3] === 1).length, total: rows.length }))
      .sort((a, b) => a.name.localeCompare(b.name, "mr")),
  ]),
);

/** Dispensaries of one taluka: vacant ones first, then by name. */
export function officesIn(positionSlug: string, taluka: string): Office[] {
  return (DATA[positionSlug]?.[taluka] ?? [])
    .map((r) => toOffice(positionSlug, taluka, r))
    .sort((a, b) => Number(b.vacant) - Number(a.vacant) || a.name.localeCompare(b.name, "mr"));
}

/** A dispensary someone may apply to: known, vacant, and in the district of the post. */
export function openOffice(position: JobPosition | undefined, officeId: string | undefined | null): Office | undefined {
  const office = findOffice(officeId);
  return position && office && office.vacant && office.positionSlug === position.slug ? office : undefined;
}

export const LEVEL_LABEL = { state: "State-level dispensary", local: "Local-level dispensary" } as const;
export const LEVEL_LABEL_MR = { state: "पशुवैद्यकीय चिकित्सालय (राज्यस्तरीय)", local: "पशुवैद्यकीय चिकित्सालय (स्थानिक)" } as const;

