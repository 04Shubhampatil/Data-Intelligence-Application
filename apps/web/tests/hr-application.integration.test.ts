import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { prisma, PERMISSIONS, effectivePermissions } from "@di/db";
import { GET as getDocument } from "@/app/api/applications/[id]/files/[index]/route";
import { assignHrAction, decideJobApplicationAction } from "@/app/(dashboard)/applications/hr-actions";
import { createUserAction, setRolePermissionAction, setUserActiveAction, setUserDistrictsAction } from "@/app/(dashboard)/settings/user-actions";
import { districtScopeFor, hasPermission, homeFor, navFor } from "@/lib/rbac";
import { JOB_POSITIONS } from "@/lib/jobs";
import { ALL_OFFICES } from "@/lib/jobs-offices";
import type { ApplicationInput } from "@/lib/validation/onboarding";
import type { CurrentUser } from "@/server/auth/session";
import { assignApplicationToHr, hrJobAccessFilter } from "@/server/services/hr-application-scope";
import { draftProgress, linkedApplicationId, saveOwnedDraft } from "@/server/services/application-draft.service";
import { getApplicationReview, listApplications, setApplicationStatus, submitApplication } from "@/server/services/job-application.service";

let actor: CurrentUser;
vi.mock("@/server/auth/session", () => ({ requireUser: async () => actor, getCurrentUser: async () => actor }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const url = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
const enabled = process.env.HR_APPLICATION_TEST === "true" && url?.hostname === "127.0.0.1" && url.pathname === "/di_candidate_test";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

it("keeps HR permissions fixed, even if broader permissions were stored", () => {
  const permissions = effectivePermissions("HR", PERMISSIONS);
  expect(permissions).toEqual(["applications:review_assigned"]);
  expect(navFor(permissions, "HR").map((entry) => entry.href)).toEqual(["/applications/hr"]);
  expect(homeFor("HR")).toBe("/applications/hr");
  expect(districtScopeFor("HR", ["legacy-district"])).toEqual([]);
  expect(effectivePermissions("HR", [])).toEqual([]);
  for (const permission of ["settings:read", "users:manage", "sync:read", "candidates:read"] as const) {
    expect(hasPermission(permissions, permission)).toBe(false);
  }
});

describe.skipIf(!enabled)("HR application review on isolated MySQL", () => {
  const tag = "hr" + Date.now();
  const mobile = "9876543221";
  const position = JOB_POSITIONS.find((job) => ALL_OFFICES.some((office) => office.positionSlug === job.slug && office.vacant))!;
  const office = ALL_OFFICES.find((item) => item.positionSlug === position.slug && item.vacant)!;
  let admin: CurrentUser;
  let hr: CurrentUser;
  let second: CurrentUser;
  let departmentId: string;
  let districtId: string;
  let otherDistrictId: string;
  let previousKey: string | undefined;
  const registrations: string[] = [];
  const applications: string[] = [];

  beforeAll(async () => {
    previousKey = process.env.CREDENTIALS_ENCRYPTION_KEY;
    process.env.CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 19).toString("base64");
    const superAdmin = await prisma.user.findUniqueOrThrow({ where: { username: "hrtestadmin" } });
    admin = { id: superAdmin.id, username: superAdmin.username, name: "Test Super Admin", role: "SUPER_ADMIN", permissions: [...PERMISSIONS], districtScopeIds: [] };
    actor = admin;
    const [district, other, department] = await Promise.all([
      prisma.district.create({ data: { name: tag + " district" } }),
      prisma.district.create({ data: { name: tag + " outside district" } }),
      prisma.departmentHead.create({ data: { name: tag + " department" } }),
    ]);
    districtId = district.id;
    otherDistrictId = other.id;
    departmentId = department.id;
    const password = "ReviewPassword2026!";
    async function create(suffix: string) {
      const username = tag + suffix;
      expect(await createUserAction(undefined, form({
        name: "Test HR " + suffix, username, password, role: "HR",
      }))).toMatchObject({ ok: true });
      const row = await prisma.user.findUniqueOrThrow({
        where: { username }, include: { role: true, districtAssignments: true, hrJobScopes: true },
      });
      expect(await bcrypt.compare(password, row.passwordHash)).toBe(true);
      expect(row.role.name).toBe("HR");
      expect(row.districtAssignments).toEqual([]);
      expect(row.hrJobScopes).toEqual([]);
      return { id: row.id, username, name: row.name, role: "HR", permissions: effectivePermissions("HR", ["applications:review_assigned"]), districtScopeIds: [] };
    }
    hr = await create("first");
    second = await create("second");

    // Legacy HR records may still have district and job assignments in the database.
    await prisma.userDistrictAssignment.create({ data: { userId: second.id, districtId } });
    await prisma.hrJobScope.create({ data: { userId: second.id, key: "department:old-scope" } });
    second.districtScopeIds = [districtId];
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { OR: [{ target: { in: [...registrations, ...applications, hr?.id ?? "", second?.id ?? ""] } }, { userId: { in: [hr?.id ?? "", second?.id ?? ""] } }] } });
    await prisma.jobApplication.deleteMany({ where: { id: { in: applications } } });
    await prisma.candidateRegistration.deleteMany({ where: { id: { in: registrations } } });
    await prisma.candidateAccount.deleteMany({ where: { mobile } });
    await prisma.user.deleteMany({ where: { username: { startsWith: tag } } });
    await prisma.departmentHead.deleteMany({ where: { id: departmentId } });
    await prisma.district.deleteMany({ where: { id: { in: [districtId, otherDistrictId].filter(Boolean) } } });
    if (previousKey === undefined) delete process.env.CREDENTIALS_ENCRYPTION_KEY;
    else process.env.CREDENTIALS_ENCRYPTION_KEY = previousKey;
    await prisma.$disconnect();
  });

  it("reviews applications across districts and records decisions while preserving Super Admin controls", async () => {
    const [draft, outside] = await Promise.all([districtId, otherDistrictId].map((targetDistrict) => prisma.candidateRegistration.create({
      data: { districtId: targetDistrict, mobile, fullName: "Synthetic Candidate", departmentHeadId: departmentId, positionSlug: position.slug, officeId: office.id, taluka: office.taluka },
    })));
    registrations.push(draft.id, outside.id);
    const draftFilter = await hrJobAccessFilter(hr.id);
    expect(await prisma.candidateRegistration.count({ where: { ...draftFilter, id: { in: registrations } } })).toBe(2);
    expect(await assignApplicationToHr(hr, "draft", draft.id, hr.id)).toBe(false);
    expect(await setUserDistrictsAction(hr.id, [districtId])).toHaveProperty("error");

    expect(await assignHrAction(undefined, form({ type: "draft", id: draft.id, hrId: hr.id }))).toMatchObject({ message: "Application assigned." });
    expect(await saveOwnedDraft(draft.id, mobile, 0, form({ firstName: "Synthetic", lastName: "Candidate", email: "candidate@example.test" }))).toHaveProperty("revision", 1);
    const assignedDraft = await prisma.candidateRegistration.findFirstOrThrow({ where: { id: draft.id, ...draftFilter } });
    expect(draftProgress(assignedDraft).percent).toBeGreaterThan(0);
    expect(draftProgress(assignedDraft).pending).toContain("Bank information");
    expect(await prisma.candidateRegistration.count({ where: { ...await hrJobAccessFilter(second.id), id: { in: registrations } } })).toBe(2);

    const applicationId = linkedApplicationId(draft.id);
    const input = { firstName: "Synthetic", lastName: "Candidate", mobile, positionSlug: position.slug, officeId: office.id } as ApplicationInput;
    const result = await submitApplication(input, office, [
      { kind: "RESUME", slot: 0, name: "resume.pdf", mime: "application/pdf", bytes: Buffer.from("%PDF-1.4 Test resume") },
      { kind: "ONBOARDING_FORM", slot: 0, name: "onboarding.pdf", mime: "application/pdf", bytes: Buffer.from("%PDF-1.4 Restricted") },
    ], { registrationId: draft.id, applicationId, revision: 1, districtId });
    applications.push(result.id);
    expect(result.id).toBe(applicationId);
    for (const alternateDistrict of [otherDistrictId, null]) {
      const extra = await prisma.jobApplication.create({ data: {
        id: linkedApplicationId(tag + (alternateDistrict ?? "-no-district")), positionSlug: "different-job",
        districtId: alternateDistrict, fullName: "Other Candidate " + tag, mobile,
        payloadEncrypted: "not used in this review", files: [],
      } });
      applications.push(extra.id);
    }
    for (const reviewer of [hr, second]) {
      const ids = (await listApplications(reviewer, "PENDING")).rows.map((row) => row.id);
      expect(ids).toEqual(expect.arrayContaining(applications));
      for (const id of applications) expect(await getApplicationReview(id, reviewer)).toMatchObject({ id });
    }

    const doc = (index: number) => getDocument(new Request("http://localhost"), { params: Promise.resolve({ id: result.id, index: String(index) }) });
    actor = second;
    expect((await doc(0)).status).toBe(200);
    expect(await assignHrAction(undefined, form({ type: "submitted", id: result.id, hrId: second.id }))).toHaveProperty("error");

    actor = hr;
    expect((await doc(0)).status).toBe(200);
    expect((await doc(1)).status).toBe(404);
    expect(await setApplicationStatus(result.id, "UNDER_REVIEW", undefined, hr)).toBe(false);
    expect(await decideJobApplicationAction(undefined, form({ id: result.id, status: "SELECTED" }))).toMatchObject({ message: "Candidate selected." });
    expect(await decideJobApplicationAction(undefined, form({ id: result.id, status: "REJECTED", note: "Already decided" }))).toHaveProperty("error");

    actor = admin;
    expect(await setApplicationStatus(result.id, "PENDING", undefined, admin)).toBe(true);
    expect(await assignHrAction(undefined, form({ type: "submitted", id: result.id, hrId: second.id }))).toMatchObject({ message: "Application assigned." });
    expect(await getApplicationReview(result.id, hr)).toMatchObject({ id: result.id });
    actor = second;
    expect(await decideJobApplicationAction(undefined, form({ id: result.id, status: "REJECTED", note: "Qualification requirement not met" }))).toMatchObject({ message: "Candidate rejected." });

    const reviewed = await getApplicationReview(result.id, admin);
    expect(reviewed).toMatchObject({ status: "REJECTED", reviewNote: "Qualification requirement not met" });
    expect(reviewed?.decisions).toEqual(expect.arrayContaining([
      expect.objectContaining({ status: "SELECTED", reviewerId: hr.id, decidedAt: expect.any(Date) }),
      expect.objectContaining({ status: "PENDING", reviewerId: admin.id }),
      expect.objectContaining({ status: "REJECTED", reviewerId: second.id, reason: "Qualification requirement not met", decidedAt: expect.any(Date) }),
    ]));

    actor = admin;
    expect(await setUserActiveAction(second.id, false)).toMatchObject({ ok: true });
    expect(await getApplicationReview(result.id, second)).toBeNull();
    expect(await assignApplicationToHr(admin, "submitted", result.id, second.id)).toBe(false);
    expect(await setUserActiveAction(second.id, true)).toMatchObject({ ok: true });
    for (const id of applications) expect(await getApplicationReview(id, second)).toMatchObject({ id });
    expect(await setRolePermissionAction("HR", "settings:read", true)).toHaveProperty("error");
    expect(await setRolePermissionAction("HR", "applications:review_assigned", false)).toMatchObject({ ok: true });
    try {
      expect(await getApplicationReview(result.id, second)).toBeNull();
      expect(await hrJobAccessFilter(second.id)).toEqual({ id: { in: [] } });
    } finally {
      expect(await setRolePermissionAction("HR", "applications:review_assigned", true)).toMatchObject({ ok: true });
    }
  });
});
