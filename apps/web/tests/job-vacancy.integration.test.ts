import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@di/db";
import { JOB_POSITIONS } from "@/lib/jobs";
import { ALL_OFFICES } from "@/lib/jobs-offices";
import type { ApplicationInput } from "@/lib/validation/onboarding";

vi.mock("@/server/auth/session", () => ({
  requireUser: async () => null,
  getCurrentUser: async () => null,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const hasDb = !!process.env.DATABASE_URL;
const TAG = `zzvac${Date.now()}`;

describe.skipIf(!hasDb)("job vacancies are filled by HR selection (MySQL)", async () => {
  const { linkedApplicationId, saveOwnedDraft } = await import("@/server/services/application-draft.service");
  const {
    ApplicationDraftChangedError,
    JobOfficeFilledError,
    submitApplication,
  } = await import("@/server/services/job-application.service");
  const { getJobVacancySnapshot, isJobOfficeAvailable } = await import("@/server/services/job-vacancy.service");
  const mobile1 = "9876010101";
  const mobile2 = "9876010102";
  const mobile3 = "9876010103";
  let previousKey: string | undefined;
  let departmentId = "";
  const registrationIds: string[] = [];
  const applicationIds: string[] = [];

  beforeAll(async () => {
    previousKey = process.env.CREDENTIALS_ENCRYPTION_KEY;
    if (!process.env.CREDENTIALS_ENCRYPTION_KEY) {
      process.env.CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 29).toString("base64");
    }
    const dept = await prisma.departmentHead.create({ data: { name: `${TAG}-dept` } });
    departmentId = dept.id;
  });

  afterAll(async () => {
    await prisma.jobApplication.deleteMany({ where: { id: { in: applicationIds } } });
    await prisma.candidateRegistration.deleteMany({ where: { id: { in: registrationIds } } });
    await prisma.candidateAccount.deleteMany({ where: { mobile: { in: [mobile1, mobile2, mobile3] } } });
    if (departmentId) await prisma.departmentHead.deleteMany({ where: { id: departmentId } });
    if (previousKey === undefined) delete process.env.CREDENTIALS_ENCRYPTION_KEY;
    else process.env.CREDENTIALS_ENCRYPTION_KEY = previousKey;
  });

  it("keeps vacancies open on submission, allows many applicants per office, and still blocks duplicates", async () => {
    const initial = await getJobVacancySnapshot();
    const jobA = JOB_POSITIONS.find(
      (p) => ALL_OFFICES.filter((o) => o.positionSlug === p.slug && o.vacant && !initial.claimedOfficeIds.has(o.id)).length >= 2,
    )!;
    const [officeA1, officeA2] = ALL_OFFICES.filter(
      (o) => o.positionSlug === jobA.slug && o.vacant && !initial.claimedOfficeIds.has(o.id),
    );
    const sourceFilled = ALL_OFFICES.find((o) => !o.vacant)!;
    expect(await isJobOfficeAvailable(sourceFilled.id)).toBe(false);
    expect(await isJobOfficeAvailable(officeA1.id)).toBe(true);

    // An incomplete draft does not change vacancy counts.
    const draft = await prisma.candidateRegistration.create({
      data: { mobile: mobile2, fullName: "Draft Candidate", departmentHeadId: departmentId, positionSlug: jobA.slug, officeId: officeA2.id, taluka: officeA2.taluka },
    });
    registrationIds.push(draft.id);
    const form = new FormData();
    form.set("firstName", "Draft");
    form.set("lastName", "Candidate");
    expect(await saveOwnedDraft(draft.id, mobile2, 0, form)).toHaveProperty("revision", 1);
    expect((await getJobVacancySnapshot()).totalAvailable).toBe(initial.totalAvailable);

    // Two different candidates apply for the same office: both are accepted and the office stays open.
    const inputA1 = { firstName: "First", lastName: "Applicant", mobile: mobile1, positionSlug: jobA.slug, officeId: officeA1.id } as ApplicationInput;
    applicationIds.push((await submitApplication(inputA1, officeA1, [])).id);
    applicationIds.push((await submitApplication({ ...inputA1, mobile: mobile3 }, officeA1, [])).id);
    expect(await isJobOfficeAvailable(officeA1.id)).toBe(true);
    const afterSubmit = await getJobVacancySnapshot();
    expect(afterSubmit.totalAvailable).toBe(initial.totalAvailable);
    expect(afterSubmit.availableByPosition[jobA.slug]).toBe(initial.availableByPosition[jobA.slug]);

    // The same mobile still can't apply twice for the same post, even for another office.
    await expect(submitApplication({ ...inputA1, officeId: officeA2.id }, officeA2, [])).rejects.toThrow();
    expect(await prisma.jobApplication.count({ where: { positionSlug: jobA.slug, mobile: mobile1 } })).toBe(1);

    // A linked submission goes through once; sending the same draft again is refused.
    const linkedId = linkedApplicationId(draft.id);
    const inputA2 = { firstName: "Draft", lastName: "Candidate", mobile: mobile2, positionSlug: jobA.slug, officeId: officeA2.id } as ApplicationInput;
    const linked = { registrationId: draft.id, applicationId: linkedId, revision: 1, districtId: null };
    applicationIds.push((await submitApplication(inputA2, officeA2, [], linked)).id);
    await expect(submitApplication(inputA2, officeA2, [], linked)).rejects.toThrow(ApplicationDraftChangedError);
    expect(await isJobOfficeAvailable(officeA2.id)).toBe(true);

    // Offices filled in the source data can't be applied to.
    await expect(
      submitApplication({ ...inputA1, mobile: mobile3, positionSlug: sourceFilled.positionSlug, officeId: sourceFilled.id }, sourceFilled, []),
    ).rejects.toThrow(JobOfficeFilledError);
  });

  it("fills a vacancy only when HR selects one of several applicants", async () => {
    const { setApplicationStatus, getVacancyApplicants } = await import("@/server/services/job-application.service");
    const { PERMISSIONS } = await import("@di/db");
    const saRole = await prisma.role.findUniqueOrThrow({ where: { name: "SUPER_ADMIN" } });
    const sa = await prisma.user.create({ data: { username: `${TAG}-sa`, name: "Vacancy Admin", passwordHash: "x", roleId: saRole.id } });
    const admin = { id: sa.id, username: sa.username, name: sa.name, role: "SUPER_ADMIN", permissions: [...PERMISSIONS], districtScopeIds: [] };
    const [mobileA, mobileB, mobileC, mobileD] = ["9876010104", "9876010105", "9876010106", "9876010107"];
    try {
      const snapshot = await getJobVacancySnapshot();
      const office = ALL_OFFICES.find((o) => o.vacant && !snapshot.claimedOfficeIds.has(o.id))!;
      const base = { lastName: "Test", positionSlug: office.positionSlug, officeId: office.id } as ApplicationInput;
      const status = async (id: string) => (await prisma.jobApplication.findUniqueOrThrow({ where: { id } })).status;

      // 1-4. Candidates A, B and C all apply for the same vacancy; all three are submitted.
      const a = await submitApplication({ ...base, firstName: "A", mobile: mobileA }, office, []);
      const b = await submitApplication({ ...base, firstName: "B", mobile: mobileB }, office, []);
      const c = await submitApplication({ ...base, firstName: "C", mobile: mobileC }, office, []);
      applicationIds.push(a.id, b.id, c.id);
      for (const id of [a.id, b.id, c.id]) expect(await status(id)).toBe("PENDING");
      expect(await isJobOfficeAvailable(office.id)).toBe(true);

      // 5. The reviewer sees all three for this vacancy (alongside any earlier applicants in the database).
      const before = await getVacancyApplicants(office.id, admin);
      const ours = new Set([a.id, b.id, c.id]);
      expect(before.rows.map((r) => r.id).filter((id) => ours.has(id))).toEqual([a.id, b.id, c.id]);
      expect(before.selectedId).toBeNull();

      // 6-7. Selecting B fills the vacancy.
      expect(await setApplicationStatus(b.id, "SELECTED", undefined, admin)).toBe(true);
      expect(await isJobOfficeAvailable(office.id)).toBe(false);
      expect((await getJobVacancySnapshot()).totalAvailable).toBe(snapshot.totalAvailable - 1);
      expect((await getVacancyApplicants(office.id, admin)).selectedId).toBe(b.id);

      // Capacity is one: a second selection for the same vacancy is refused and changes nothing.
      await expect(setApplicationStatus(a.id, "SELECTED", undefined, admin)).rejects.toThrow(JobOfficeFilledError);
      expect(await status(a.id)).toBe("PENDING");

      // 8. A and C are rejected; the vacancy stays filled by B and the history is kept.
      expect(await setApplicationStatus(a.id, "REJECTED", "not selected", admin)).toBe(true);
      expect(await setApplicationStatus(c.id, "REJECTED", "not selected", admin)).toBe(true);
      expect(await isJobOfficeAvailable(office.id)).toBe(false);
      expect(await prisma.jobApplicationDecision.count({ where: { applicationId: { in: [a.id, b.id, c.id] } } })).toBe(3);

      // 9. No one else can apply once the vacancy is filled.
      await expect(submitApplication({ ...base, firstName: "D", mobile: mobileD }, office, [])).rejects.toThrow(JobOfficeFilledError);

      // Moving B out of "Selected" frees the vacancy; then two selections at once: only one wins.
      expect(await setApplicationStatus(b.id, "UNDER_REVIEW", undefined, admin)).toBe(true);
      expect(await isJobOfficeAvailable(office.id)).toBe(true);
      const race = await Promise.allSettled([
        setApplicationStatus(a.id, "SELECTED", undefined, admin),
        setApplicationStatus(c.id, "SELECTED", undefined, admin),
      ]);
      expect(race.filter((r) => r.status === "fulfilled" && r.value === true)).toHaveLength(1);
      const selected = await prisma.jobApplication.count({ where: { id: { in: [a.id, b.id, c.id] }, status: "SELECTED" } });
      expect(selected).toBe(1);
      expect(await prisma.jobOfficeClaim.count({ where: { officeId: office.id } })).toBe(1);
    } finally {
      await prisma.jobApplicationDecision.deleteMany({ where: { reviewerId: sa.id } });
      await prisma.jobApplication.deleteMany({ where: { id: { in: applicationIds } } });
      await prisma.candidateAccount.deleteMany({ where: { mobile: { in: [mobileA, mobileB, mobileC, mobileD] } } });
      await prisma.user.delete({ where: { id: sa.id } });
    }
  });
});
