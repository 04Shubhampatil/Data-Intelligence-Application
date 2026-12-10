import { describe, expect, it } from "vitest";
import { findPosition, isOpen, JOB_POSITIONS, JOB_SLUGS, JOB_TOTALS, vacancies } from "@/lib/jobs";
import { applicationSchema } from "@/lib/validation/onboarding";

describe("job positions", () => {
  it("lists all 36 districts with unique slugs", () => {
    expect(JOB_POSITIONS).toHaveLength(36);
    expect(new Set(JOB_SLUGS).size).toBe(36);
    // Mumbai City and Mumbai Suburban share one district record.
    expect(new Set(JOB_POSITIONS.map((p) => p.dbName)).size).toBe(35);
  });

  it("matches the totals printed in the government letter", () => {
    expect(JOB_TOTALS.state).toEqual({ sanctioned: 666, working: 131, vacant: 535 });
    expect(JOB_TOTALS.local).toEqual({ sanctioned: 3773, working: 1766, vacant: 2007 });
    expect(JOB_POSITIONS.reduce((n, p) => n + vacancies(p), 0)).toBe(2542);
  });

  it("finds a position by slug and only opens ones with vacancies", () => {
    const first = JOB_POSITIONS[0]!;
    expect(findPosition(first.slug)).toBe(first);
    expect(findPosition("no-such-post")).toBeUndefined();
    for (const p of JOB_POSITIONS) expect(isOpen(p)).toBe(vacancies(p) > 0);
  });
});

describe("applicationSchema", () => {
  it("rejects an unknown position", () => {
    const r = applicationSchema.safeParse({ positionSlug: "no-such-post" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => i.path[0] === "positionSlug")).toBe(true);
  });

  it("does not ask applicants for office-only fields", () => {
    const r = applicationSchema.safeParse({ positionSlug: JOB_SLUGS[0] });
    expect(r.success).toBe(false);
    if (!r.success) {
      const paths = new Set(r.error.issues.map((i) => String(i.path[0])));
      for (const k of ["officialEmail", "employeeType", "departmentId", "designationId", "districtId", "joiningDate", "positionSlug", "preference"]) expect(paths.has(k)).toBe(false);
    }
  });

  it("rejects a filled honeypot", () => {
    const r = applicationSchema.safeParse({ positionSlug: JOB_SLUGS[0], website: "http://spam.example" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => i.path[0] === "website")).toBe(true);
  });
});

describe("dispensaries by district and taluka", async () => {
  const { ALL_OFFICES, TALUKA_OPTIONS, officesIn, openOffice, withVacancyClaims } = await import("@/lib/jobs-offices");

  it("has every dispensary of the letter, with the same vacancy totals", () => {
    const count = (level: "state" | "local", vacant?: boolean) => ALL_OFFICES.filter((o) => o.level === level && (vacant === undefined || o.vacant === vacant)).length;
    expect(count("state")).toBe(JOB_TOTALS.state.sanctioned);
    expect(count("state", true)).toBe(JOB_TOTALS.state.vacant);
    expect(count("local")).toBe(JOB_TOTALS.local.sanctioned);
    expect(count("local", true)).toBe(JOB_TOTALS.local.vacant);
    expect(new Set(ALL_OFFICES.map((o) => o.id)).size).toBe(ALL_OFFICES.length);
  });

  it("lists talukas per district with their vacancy counts", () => {
    for (const p of JOB_POSITIONS) {
      for (const t of TALUKA_OPTIONS[p.slug]!) {
        const offices = officesIn(p.slug, t.name);
        expect(offices.length).toBe(t.total);
        expect(offices.filter((o) => o.vacant).length).toBe(t.vacant);
      }
    }
    expect(TALUKA_OPTIONS["multipurpose-worker-pune"]!.map((t) => t.name)).toContain("आंबेगाव");
  });

  it("opens only vacant dispensaries of the post's own district", () => {
    const pune = findPosition("multipurpose-worker-pune")!;
    const vacant = ALL_OFFICES.find((o) => o.positionSlug === pune.slug && o.vacant)!;
    const filled = ALL_OFFICES.find((o) => o.positionSlug === pune.slug && !o.vacant)!;
    const elsewhere = ALL_OFFICES.find((o) => o.positionSlug !== pune.slug && o.vacant)!;
    expect(openOffice(pune, vacant.id)).toBe(vacant);
    expect(openOffice(pune, filled.id)).toBeUndefined();
    expect(openOffice(pune, elsewhere.id)).toBeUndefined();
    expect(openOffice(pune, "o9999")).toBeUndefined();
  });

  it("decreases vacancy totals only for claimed offices and never reopens source-filled offices", () => {
    const first = ALL_OFFICES.find((office) => office.vacant)!;
    const sourceFilled = ALL_OFFICES.find((office) => !office.vacant)!;
    const before = ALL_OFFICES.filter((office) => office.vacant).length;
    const updated = withVacancyClaims(ALL_OFFICES, new Set([first.id, sourceFilled.id]));

    expect(updated.filter((office) => office.vacant)).toHaveLength(before - 1);
    expect(updated.find((office) => office.id === first.id)?.vacant).toBe(false);
    expect(updated.find((office) => office.id === sourceFilled.id)?.vacant).toBe(false);
  });
});

describe("applicationSchema office", () => {
  it("requires the dispensary id", () => {
    const r = applicationSchema.safeParse({ positionSlug: JOB_SLUGS[0], officeId: "nope" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => i.path[0] === "officeId")).toBe(true);
  });
});
