import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@di/db";
import { createCandidateLinkAction } from "@/app/(dashboard)/candidates/new/link-actions";
import { candidateLogout, sendLoginOtp, verifyLoginOtp } from "@/app/candidate/actions";
import { saveLinkedDraft, submitLinkedApplicationAction } from "@/app/register/[id]/actions";
import { JOB_POSITIONS } from "@/lib/jobs";
import { ALL_OFFICES } from "@/lib/jobs-offices";
import { DECLARATION_KEYS } from "@/lib/validation/declarations";
import { REQUIRED_UPLOADS } from "@/lib/validation/onboarding";
import { candidateSession } from "@/server/auth/candidate-session";
import { adminRegistrationScope, draftProgress, linkedApplicationId, ownedRegistration, readDraft } from "@/server/services/application-draft.service";
import { applicationAnswers, getApplication, getCandidateApplication, readCandidateApplicationFile, setApplicationStatus } from "@/server/services/job-application.service";
import type { CurrentUser } from "@/server/auth/session";

const mock = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  admin: { id: "", username: "workflow-test", name: "Workflow admin", role: "SUPER_ADMIN", districtScopeIds: [], permissions: [] } as CurrentUser,
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) => ({ value: mock.jar.get(name) }),
    set: (name: string, value: string) => mock.jar.set(name, value),
  }),
}));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error("Redirect " + url); } }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/server/auth/session", () => ({ requireUser: async () => mock.admin }));

const testDb = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
const enabled = process.env.CANDIDATE_WORKFLOW_TEST === "true" && testDb?.hostname === "127.0.0.1" && testDb.pathname === "/di_candidate_test";
const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) fd.set(key, value);
  return fd;
};

describe.skipIf(!enabled)("candidate application workflow with isolated MySQL", () => {
  const mobile = "9890000123";
  const other = "9890000456";
  const otpMobile = "9890000789";
  const newcomer = "9890000999";
  const tag = "Workflow " + Date.now();
  const position = JOB_POSITIONS.find((job) => ALL_OFFICES.filter((office) => office.positionSlug === job.slug && office.vacant).length >= 3)!;
  const offices = ALL_OFFICES.filter((office) => office.positionSlug === position.slug && office.vacant).slice(0, 3);
  let org: Record<string, string>;
  const ids: string[] = [];
  let districtId: string;
  let previous: NodeJS.ProcessEnv;

  beforeAll(async () => {
    previous = { ...process.env };
    process.env.AUTH_SECRET = "isolated-test-candidate-auth-secret";
    process.env.CANDIDATE_TEST_OTP = "true";
    process.env.CANDIDATE_SMS_WEBHOOK_URL = "";
    process.env.CLAMAV_HOST = "";
    process.env.CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 12).toString("base64");
    const district = await prisma.district.upsert({ where: { name: position.dbName }, create: { name: position.dbName }, update: {} });
    districtId = district.id;
    const head = await prisma.departmentHead.create({ data: { name: tag } });
    const project = await prisma.department.create({ data: { name: tag } });
    const subProject = await prisma.subProject.create({ data: { name: tag, departmentHeadId: head.id } });
    const designation = await prisma.designation.create({ data: { name: tag } });
    const admin = await prisma.user.findFirstOrThrow();
    mock.admin.id = admin.id;
    org = { districtId, departmentHeadId: head.id, departmentId: project.id, subProjectId: subProject.id, designationId: designation.id };
  });

  afterAll(async () => {
    if (ids.length) {
      const applications = await prisma.jobApplication.findMany({ where: { registrationId: { in: ids } }, select: { id: true } });
      await prisma.jobApplication.deleteMany({ where: { registrationId: { in: ids } } });
      await prisma.candidateRegistration.deleteMany({ where: { id: { in: ids } } });
      await prisma.auditLog.deleteMany({ where: { target: { in: [...ids, ...applications.map((item) => item.id)] } } });
    }
    await prisma.candidateAccount.deleteMany({ where: { mobile: { in: [mobile, other, otpMobile, newcomer] } } });
    if (org) {
      await prisma.subProject.delete({ where: { id: org.subProjectId } });
      await prisma.departmentHead.delete({ where: { id: org.departmentHeadId } });
      await prisma.department.delete({ where: { id: org.departmentId } });
      await prisma.designation.delete({ where: { id: org.designationId } });
    }
    for (const key of ["AUTH_SECRET", "CANDIDATE_TEST_OTP", "CANDIDATE_SMS_WEBHOOK_URL", "CLAMAV_HOST", "CREDENTIALS_ENCRYPTION_KEY"]) {
      if (previous?.[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
    await prisma.$disconnect();
  });

  async function signIn(number: string) {
    expect(await sendLoginOtp(undefined, form({ mobile: number }))).toMatchObject({ sent: true, message: "Testing OTP: 1234" });
    expect(await verifyLoginOtp(undefined, form({ mobile: number, otp: "5678" }))).toHaveProperty("error");
    await expect(verifyLoginOtp(undefined, form({ mobile: number, otp: "1234" }))).rejects.toThrow("Redirect /candidate");
    expect(await candidateSession()).toMatchObject({ mobile: number });
    expect(await verifyLoginOtp(undefined, form({ mobile: number, otp: "1234" }))).toHaveProperty("error");
  }

  it("rejects missing, expired and over-attempted OTPs and accepts a fresh code only once", async () => {
    await prisma.candidateAccount.create({ data: { mobile: otpMobile } });
    mock.jar.clear();
    const login = { mobile: otpMobile };
    const correct = { ...login, otp: "1234" };
    const reject = () => expect(verifyLoginOtp(undefined, form(correct))).resolves.toHaveProperty("error");
    await reject();

    expect(await sendLoginOtp(undefined, form(login))).toMatchObject({ sent: true });
    expect(await sendLoginOtp(undefined, form(login))).toMatchObject({ sent: true, message: "An OTP has been sent to this mobile number." });
    await prisma.candidateAccount.update({
      where: login, data: { otpExpiresAt: new Date(Date.now() - 1000), otpIssuedAt: new Date(Date.now() - 6 * 60_000) },
    });
    await reject();
    expect(await sendLoginOtp(undefined, form(login))).toMatchObject({ sent: true });
    for (let attempt = 0; attempt < 5; attempt++) {
      expect(await verifyLoginOtp(undefined, form({ ...login, otp: "5678" }))).toHaveProperty("error");
    }
    await reject();
    expect(await candidateSession()).toBeNull();

    await prisma.candidateAccount.update({ where: login, data: { otpIssuedAt: new Date(Date.now() - 61_000) } });
    expect(await sendLoginOtp(undefined, form(login))).toMatchObject({ sent: true });
    await expect(verifyLoginOtp(undefined, form(correct))).rejects.toThrow("Redirect /candidate");
    expect(await candidateSession()).toMatchObject({ mobile: otpMobile });
    await reject();
    await expect(candidateLogout()).rejects.toThrow("Redirect /candidate/login");
    expect(await candidateSession()).toBeNull();
  });

  it("lets a first-time mobile sign in: the first OTP request creates its account", async () => {
    mock.jar.clear();
    await prisma.candidateAccount.deleteMany({ where: { mobile: newcomer } });
    expect(await sendLoginOtp(undefined, form({ mobile: newcomer }))).toMatchObject({ sent: true, message: "Testing OTP: 1234" });
    expect(await prisma.candidateAccount.count({ where: { mobile: newcomer } })).toBe(1);
    await expect(verifyLoginOtp(undefined, form({ mobile: newcomer, otp: "1234" }))).rejects.toThrow("Redirect /candidate");
    expect(await candidateSession()).toMatchObject({ mobile: newcomer });
    await expect(candidateLogout()).rejects.toThrow("Redirect /candidate/login");
  });

  it("generates links, resumes a 30% draft after OTP sign-in, submits, reviews and enforces ownership", async () => {
    for (const [index, office] of offices.entries()) {
      const result = await createCandidateLinkAction(undefined, form({
        ...org, officeId: office.id, taluka: office.taluka, prefix: "Mr.", firstName: "Test",
        lastName: "Candidate", fatherName: "Example", aadhaar: "123412349876", mobile: index === 2 ? other : mobile,
      }));
      expect(result, JSON.stringify(result)).toMatchObject({ ok: true });
      ids.push(new URL(result!.link!).pathname.split("/").at(-1)!);
    }
    const [id, anotherId, otherId] = ids;
    expect(await prisma.candidateAccount.count({ where: { mobile } })).toBe(1);
    expect(new Set(ids.map(linkedApplicationId)).size).toBe(3);
    await signIn(mobile);
    expect(await prisma.candidateRegistration.findMany({ where: { mobile: (await candidateSession())!.mobile }, select: { id: true } }))
      .toEqual(expect.arrayContaining([{ id }, { id: anotherId }]));
    expect(draftProgress((await ownedRegistration(id, mobile))!).percent).toBe(0);
    expect(await saveLinkedDraft(otherId, 0, form({ firstName: "Unauthorised" }))).toHaveProperty("error");

    const partial = {
      prefix: "Mr.", firstName: "Test", lastName: "Candidate", fatherOrHusbandName: "Example", nameMarathi: "Test", gender: "Male",
      email: "candidate@example.test", mobile, whatsapp: mobile, alternateContact: mobile, dateOfBirth: "1991-05-12", nationality: "Indian",
      panName: "TEST CANDIDATE", aadhaarName: "TEST CANDIDATE",
      "permanentAddress.line": "Main Road", "permanentAddress.state": "MAHARASHTRA", "permanentAddress.district": "Pune",
    };
    expect(await saveLinkedDraft(id, 0, form(partial))).toMatchObject({ percent: 30, revision: 1 });
    expect(await saveLinkedDraft(id, 0, form({ firstName: "Stale" }))).toHaveProperty("error");
    const sessionBeforeLogout = mock.jar.get("candidate-session")!;
    await expect(candidateLogout()).rejects.toThrow("Redirect /candidate/login");
    mock.jar.set("candidate-session", sessionBeforeLogout);
    expect(await candidateSession()).toBeNull();
    await signIn(mobile);
    const resumed = (await ownedRegistration(id, mobile))!;
    expect(draftProgress(resumed)).toMatchObject({ percent: 30 });
    expect(readDraft(resumed).fields).toMatchObject(partial);
    expect(draftProgress((await prisma.candidateRegistration.findFirstOrThrow({
      where: { id, ...adminRegistrationScope({ districtScopeIds: [districtId] }) },
    }))).percent).toBe(30);

    const fields = {
      ...partial, sameAsPermanent: "on", "permanentAddress.taluka": "Pune", "permanentAddress.pincode": "411001",
      bankName: "State Bank of India", accountNumber: "12345678901", bankBranch: "Main", ifsc: "SBIN0001234", accountHolder: "TEST CANDIDATE",
      aadhaarNo: "123412349876", pan: "ABCDE1234F", domicileState: "MAHARASHTRA", placeOfBirth: "Pune",
      nativeDistrict: "Pune", yearsAtPermanentAddress: "10", schoolingInState: "Yes", localBody: "Gram Panchayat",
      hasCasteCertificate: "No", criminalCase: "No", policeJurisdiction: "Pune City", "nominee.name": "Example",
      "nominee.gender": "Male", "nominee.dateOfBirth": "1961-01-01", "nominee.mobile": other, "nominee.relationship": "Father",
      ...Object.fromEntries(DECLARATION_KEYS.map((key) => ["decl." + key, "on"])),
    };
    const complete = form(fields);
    for (const kind of REQUIRED_UPLOADS) complete.set("file." + kind, new File(["%PDF-1.4 test"], kind + ".pdf", { type: "application/pdf" }));
    expect(await saveLinkedDraft(id, 1, complete)).toMatchObject({ percent: 100, revision: 2, aadhaar: "9876" });
    const ready = (await ownedRegistration(id, mobile))!;
    expect(draftProgress(ready).pending).toEqual([]);
    expect(readDraft(ready).fields).not.toHaveProperty("aadhaarNo");

    const submit = form({ ...fields, registrationId: id, draftRevision: "2", positionSlug: position.slug, officeId: offices[0].id, aadhaarNo: "" });
    submit.set("file.ONBOARDING_FORM", new File(["%PDF-1.4 test form"], "submitted-form.pdf", { type: "application/pdf" }));
    expect(await submitLinkedApplicationAction(undefined, submit)).toMatchObject({ ok: true });
    const appId = linkedApplicationId(id);
    const received = (await getCandidateApplication(appId, mobile))!;
    expect(received.status).toBe("PENDING");
    expect(applicationAnswers(received).aadhaarNo).toBe("9876");
    expect((await readCandidateApplicationFile(appId, 0, mobile))?.file.kind).toBe("ONBOARDING_FORM");
    expect(await getApplication(appId, mock.admin)).toMatchObject({ id: appId, status: "PENDING" });
    expect(await setApplicationStatus(appId, "UNDER_REVIEW", undefined, mock.admin)).toBe(true);
    expect(await getCandidateApplication(appId, mobile)).toMatchObject({ status: "UNDER_REVIEW" });

    const second = form({ ...fields, registrationId: anotherId, draftRevision: "0", positionSlug: position.slug, officeId: offices[1].id });
    for (const kind of [...REQUIRED_UPLOADS, "ONBOARDING_FORM"]) {
      second.set("file." + kind, new File(["%PDF-1.4 second application"], kind + ".pdf", { type: "application/pdf" }));
    }
    expect(await submitLinkedApplicationAction(undefined, second)).toMatchObject({ ok: true });
    expect(await prisma.jobApplication.count({ where: { mobile, positionSlug: position.slug } })).toBe(2);

    const invitation = { registrationId: otherId };
    expect(await sendLoginOtp(undefined, form(invitation))).toMatchObject({ sent: true });
    await expect(verifyLoginOtp(undefined, form({ ...invitation, otp: "1234" }))).rejects.toThrow("Redirect /register/" + otherId);
    expect(await candidateSession()).toMatchObject({ mobile: other });
    expect(await getCandidateApplication(linkedApplicationId(anotherId), other)).toBeNull();
    expect(await getCandidateApplication(appId, other)).toBeNull();
    expect(await readCandidateApplicationFile(appId, 0, other)).toBeNull();
    expect(await submitLinkedApplicationAction(undefined, submit)).toHaveProperty("error");
  });
});
