import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PERMISSIONS, effectivePermissions, prisma } from "@di/db";
import type { CurrentUser } from "@/server/auth/session";

const hasDb = !!process.env.DATABASE_URL;
const TAG = `zzhr${Date.now()}`;
const MOBILE = "9876500111";

let actor: CurrentUser;
vi.mock("@/server/auth/session", () => ({
  requireUser: async () => actor,
  getCurrentUser: async () => actor,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
}

describe.skipIf(!hasDb)("HR all-district application permissions (MySQL)", async () => {
  const { decideJobApplicationAction } = await import("@/app/(dashboard)/applications/hr-actions");
  const { createUserAction, setRolePermissionAction, setUserActiveAction } = await import("@/app/(dashboard)/settings/user-actions");
  const { draftProgress, linkedApplicationId, saveOwnedDraft } = await import("@/server/services/application-draft.service");
  const { hrJobAccessFilter } = await import("@/server/services/hr-application-scope");
  const { getApplicationReview, listApplications, setApplicationStatus } = await import("@/server/services/job-application.service");

  let admin: CurrentUser;
  let hrUser: CurrentUser;
  let districtAId = "";
  let districtBId = "";
  let departmentId = "";
  const registrationIds: string[] = [];
  const applicationIds: string[] = [];
  let previousKey: string | undefined;

  beforeAll(async () => {
    previousKey = process.env.CREDENTIALS_ENCRYPTION_KEY;
    if (!process.env.CREDENTIALS_ENCRYPTION_KEY) {
      process.env.CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 23).toString("base64");
    }
    const saRole = await prisma.role.findUniqueOrThrow({ where: { name: "SUPER_ADMIN" } });
    const sa = await prisma.user.create({
      data: { username: `${TAG}-sa`, name: "Test Super Admin", passwordHash: "x", roleId: saRole.id },
    });
    admin = {
      id: sa.id,
      username: sa.username,
      name: sa.name,
      role: "SUPER_ADMIN",
      permissions: [...PERMISSIONS],
      districtScopeIds: [],
    };
    actor = admin;

    const [dA, dB, dept] = await Promise.all([
      prisma.district.create({ data: { name: `${TAG} District A` } }),
      prisma.district.create({ data: { name: `${TAG} District B` } }),
      prisma.departmentHead.create({ data: { name: `${TAG} Dept` } }),
    ]);
    districtAId = dA.id;
    districtBId = dB.id;
    departmentId = dept.id;

    expect(
      await createUserAction(
        undefined,
        form({ name: "HR Reviewer", username: `${TAG}-hr`, password: "HrPassword2026!", role: "HR" }),
      ),
    ).toMatchObject({ ok: true });

    const createdHr = await prisma.user.findUniqueOrThrow({ where: { username: `${TAG}-hr` } });
    // Even if a legacy district assignment exists in DB, HR must still see all districts.
    await prisma.userDistrictAssignment.create({ data: { userId: createdHr.id, districtId: districtAId } });

    hrUser = {
      id: createdHr.id,
      username: createdHr.username,
      name: createdHr.name,
      role: "HR",
      permissions: effectivePermissions("HR", ["applications:review_assigned"]),
      districtScopeIds: [],
    };
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: {
        OR: [
          { target: { in: [...registrationIds, ...applicationIds, hrUser?.id ?? "", admin?.id ?? ""] } },
          { userId: { in: [hrUser?.id ?? "", admin?.id ?? ""] } },
        ],
      },
    });
    await prisma.jobApplication.deleteMany({ where: { id: { in: applicationIds } } });
    await prisma.candidateRegistration.deleteMany({ where: { id: { in: registrationIds } } });
    await prisma.user.deleteMany({ where: { username: { startsWith: TAG } } });
    if (departmentId) await prisma.departmentHead.deleteMany({ where: { id: departmentId } });
    await prisma.district.deleteMany({ where: { id: { in: [districtAId, districtBId].filter(Boolean) } } });
    if (previousKey === undefined) delete process.env.CREDENTIALS_ENCRYPTION_KEY;
    else process.env.CREDENTIALS_ENCRYPTION_KEY = previousKey;
  });

  it("allows HR to view drafts and applications across every district and select or reject candidates", async () => {
    const [draftA, draftB] = await Promise.all([
      prisma.candidateRegistration.create({
        data: {
          districtId: districtAId,
          mobile: MOBILE,
          fullName: "Candidate A",
          departmentHeadId: departmentId,
          positionSlug: "test-post",
          officeId: "O1",
        },
      }),
      prisma.candidateRegistration.create({
        data: {
          districtId: districtBId,
          mobile: MOBILE,
          fullName: "Candidate B",
          departmentHeadId: departmentId,
          positionSlug: "test-post",
          officeId: "O2",
        },
      }),
    ]);
    registrationIds.push(draftA.id, draftB.id);

    expect(await saveOwnedDraft(draftB.id, MOBILE, 0, form({ firstName: "Candidate", lastName: "B", email: "b@example.test" }))).toHaveProperty("revision", 1);

    const hrFilter = await hrJobAccessFilter(hrUser.id);
    expect(hrFilter).toEqual({});
    const visibleDrafts = await prisma.candidateRegistration.findMany({
      where: { ...hrFilter, id: { in: registrationIds } },
    });
    expect(visibleDrafts).toHaveLength(2);
    const updatedDraftB = visibleDrafts.find((d) => d.id === draftB.id)!;
    expect(draftProgress(updatedDraftB).percent).toBeGreaterThan(0);

    const appAId = linkedApplicationId(`${TAG}-a`);
    const appBId = linkedApplicationId(`${TAG}-b`);
    const appNullId = linkedApplicationId(`${TAG}-null`);
    applicationIds.push(appAId, appBId, appNullId);

    await prisma.jobApplication.createMany({
      data: [
        { id: appAId, positionSlug: "test-post", districtId: districtAId, fullName: "App A", mobile: MOBILE, payloadEncrypted: "enc", files: [] },
        { id: appBId, positionSlug: "test-post", districtId: districtBId, fullName: "App B", mobile: MOBILE, payloadEncrypted: "enc", files: [] },
        { id: appNullId, positionSlug: "test-post", districtId: null, fullName: "App Global", mobile: MOBILE, payloadEncrypted: "enc", files: [] },
      ],
    });

    const list = await listApplications(hrUser, "PENDING");
    expect(list.rows.map((r) => r.id)).toEqual(expect.arrayContaining(applicationIds));
    for (const appId of applicationIds) {
      expect(await getApplicationReview(appId, hrUser)).toMatchObject({ id: appId });
    }

    actor = hrUser;
    expect(await setApplicationStatus(appBId, "UNDER_REVIEW", undefined, hrUser)).toBe(false);
    expect(await decideJobApplicationAction(undefined, form({ id: appAId, status: "SHORTLISTED" }))).toMatchObject({ message: "Candidate shortlisted." });
    expect((await listApplications(hrUser, "SHORTLISTED")).rows.map((r) => r.id)).toContain(appAId);
    expect(await decideJobApplicationAction(undefined, form({ id: appAId, status: "SELECTED" }))).toMatchObject({ message: "Candidate selected." });
    expect(await decideJobApplicationAction(undefined, form({ id: appBId, status: "SELECTED" }))).toMatchObject({ message: "Candidate selected." });
    expect(await decideJobApplicationAction(undefined, form({ id: appNullId, status: "REJECTED", note: "Not eligible" }))).toMatchObject({ message: "Candidate rejected." });
    expect(await decideJobApplicationAction(undefined, form({ id: appBId, status: "REJECTED", note: "Cannot change" }))).toHaveProperty("error");

    const updatedA = await getApplicationReview(appAId, admin);
    const updatedB = await getApplicationReview(appBId, admin);
    const updatedNull = await getApplicationReview(appNullId, admin);
    expect(updatedA).toMatchObject({ status: "SELECTED" });
    expect(updatedB).toMatchObject({ status: "SELECTED" });
    expect(updatedNull).toMatchObject({ status: "REJECTED", reviewNote: "Not eligible" });

    actor = admin;
    expect(await setRolePermissionAction("HR", "applications:review_assigned", false)).toMatchObject({ ok: true });
    try {
      expect(await hrJobAccessFilter(hrUser.id)).toEqual({ id: { in: [] } });
      expect(await getApplicationReview(appAId, { ...hrUser, permissions: [] })).toBeNull();
    } finally {
      expect(await setRolePermissionAction("HR", "applications:review_assigned", true)).toMatchObject({ ok: true });
    }

    expect(await setUserActiveAction(hrUser.id, false)).toMatchObject({ ok: true });
    expect(await hrJobAccessFilter(hrUser.id)).toEqual({ id: { in: [] } });
    expect(await setUserActiveAction(hrUser.id, true)).toMatchObject({ ok: true });
    expect(await hrJobAccessFilter(hrUser.id)).toEqual({});
  });
});
