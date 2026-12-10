import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { decryptBytes, decryptSecret, DOCUMENT_DEFS, DOCUMENT_MIME_EXT, encryptBytes, encryptSecret, LocalFileStorage, sha256Hex, type DocumentKind } from "@di/core";
import { prisma, Prisma } from "@di/db";
import type { CurrentUser } from "@/server/auth/session";
import { isScoped } from "@/server/auth/scope";
import { hasPermission } from "@/lib/rbac";
import { findPosition, type ApplicationStatus } from "@/lib/jobs";
import type { Office } from "@/lib/jobs-offices";
import type { ApplicationInput } from "@/lib/validation/onboarding";
import type { Upload } from "./onboarding.service";
import { canReadJobApplications, hrJobAccessFilter, hrAssigneeSelect } from "./hr-application-scope";

/** One stored file of an application, as kept in JobApplication.files. */
export type ApplicationFile = { kind: DocumentKind; slot: number; name: string; mime: string; size: number; sha256: string; key: string };
export class JobOfficeFilledError extends Error {
  constructor() {
    super("This position has already been filled.");
    this.name = "JobOfficeFilledError";
  }
}
export class ApplicationDraftChangedError extends Error {}

const payloadAad = (id: string) => `di-application:${id}`;
const fileAad = (id: string, kind: string, sha256: string) => `di-application-file:${id}:${kind}:${sha256}`;

/** The app's district for a post, by name. Null when the district is not in the lookup table. */
async function districtIdFor(dbName: string): Promise<string | null> {
  const d = await prisma.district.findUnique({ where: { name: dbName }, select: { id: true } });
  return d?.id ?? null;
}

export async function findApplication(positionSlug: string, mobile: string) {
  return prisma.jobApplication.findFirst({ where: { positionSlug, mobile }, select: { id: true } });
}

/**
 * Stores a public application. Every file is AES-256-GCM encrypted in private storage and the answers are
 * encrypted into the row; both are bound to this application's id, so neither can be moved to another row.
 * The full Aadhaar number never reaches this function (the form schema keeps only the last 4 digits).
 */
export async function submitApplication(
  input: ApplicationInput,
  office: Office,
  uploads: Upload[],
  linked?: { registrationId: string; applicationId: string; revision: number; districtId: string | null },
  /** The applicant was signed in to the candidate portal (OTP-verified) with `input.mobile`. */
  mobileVerified = false,
): Promise<{ id: string; reference: string }> {
  const position = findPosition(input.positionSlug);
  if (!position || office.positionSlug !== position.slug) throw new Error("Unknown post");
  if (!office.vacant) throw new JobOfficeFilledError();
  const id = linked?.applicationId ?? randomBytes(12).toString("hex");
  const storage = new LocalFileStorage();
  const files: ApplicationFile[] = [];
  try {
    for (const u of uploads) {
      const sha = sha256Hex(u.bytes);
      const key = `applications/${id}/${u.kind}-${u.slot}-${randomUUID()}.${DOCUMENT_MIME_EXT[u.mime]}`;
      files.push({ kind: u.kind, slot: u.slot, name: u.name, mime: u.mime, size: u.bytes.byteLength, sha256: sha, key });
      await storage.put(key, encryptBytes(u.bytes, fileAad(id, u.kind, sha)));
    }
    const { website: _honeypot, decl: _raw, ...answers } = input;
    const districtId = linked ? linked.districtId : await districtIdFor(position.dbName);
    await prisma.$transaction(async (tx) => {
      let hrAssigneeId: string | null = null;
      if (linked) {
        const result = await tx.candidateRegistration.updateMany({
          where: { id: linked.registrationId, mobile: input.mobile, status: "PENDING", draftRevision: linked.revision },
          data: {
            status: "APPROVED", reviewedAt: new Date(), reviewNote: "Completed through admin-generated application link",
            lastActivityAt: new Date(), draftEncrypted: null, draftFiles: Prisma.DbNull,
          },
        });
        if (result.count !== 1) throw new ApplicationDraftChangedError();
        const registration = await tx.candidateRegistration.findUniqueOrThrow({
          where: { id: linked.registrationId }, select: { hrAssigneeId: true },
        });
        hrAssigneeId = registration.hrAssigneeId;
      }
      // Many candidates may apply for the same dispensary; only a selected candidate fills it.
      if (await tx.jobOfficeClaim.findUnique({ where: { officeId: office.id }, select: { officeId: true } })) throw new JobOfficeFilledError();
      await tx.candidateAccount.createMany({ data: [{ mobile: input.mobile }], skipDuplicates: true });
      await tx.jobApplication.create({
        data: {
          id,
          positionSlug: position.slug,
          districtId,
          fullName: [input.firstName, input.lastName].join(" ").replace(/\s+/g, " ").trim().slice(0, 150),
          mobile: input.mobile,
          registrationId: linked?.registrationId,
          hrAssigneeId,
          publicMobile: linked ? null : input.mobile,
          mobileVerified,
          taluka: office.taluka,
          officeId: office.id,
          office: office.name,
          payloadEncrypted: encryptSecret(JSON.stringify(answers), undefined, payloadAad(id)),
          files: files as unknown as Prisma.InputJsonValue,
        },
      });
    });
  } catch (e) {
    // Don't leave orphaned files behind when the row could not be written (e.g. a duplicate).
    await Promise.all(files.map((f) => storage.delete(f.key).catch(() => undefined)));
    throw e;
  }
  return { id, reference: referenceOf(id) };
}

/** Short reference shown to the applicant and in the admin list, e.g. APP-3F9A-21C4. */
export const referenceOf = (id: string) => `APP-${id.slice(0, 4).toUpperCase()}-${id.slice(4, 8).toUpperCase()}`;

/** District roles see only applications for their districts; applications without a district are for global users. */
function applicationScope(user: Pick<CurrentUser, "districtScopeIds">): Prisma.JobApplicationWhereInput {
  return isScoped(user) ? { districtId: { in: user.districtScopeIds } } : {};
}

const listSelect = {
  id: true, positionSlug: true, fullName: true, mobile: true, taluka: true, officeId: true, office: true, status: true, reviewNote: true, reviewedAt: true, createdAt: true, files: true,
  mobileVerified: true,
  district: { select: { name: true } },
  hrAssignee: { select: hrAssigneeSelect },
  registration: {
    select: {
      departmentHead: { select: { name: true } }, department: { select: { name: true } },
      subProject: { select: { name: true } }, designation: { select: { name: true } },
    },
  },
} satisfies Prisma.JobApplicationSelect;

export async function listApplications(user: CurrentUser, status: ApplicationStatus) {
  const where = user.role === "HR" ? await hrJobAccessFilter(user.id) : applicationScope(user);
  const [rows, counts] = await Promise.all([
    prisma.jobApplication.findMany({ where: { ...where, status }, orderBy: { createdAt: "desc" }, take: 200, select: listSelect }),
    prisma.jobApplication.groupBy({ by: ["status"], where, _count: { _all: true } }),
  ]);
  return { rows, counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Partial<Record<ApplicationStatus, number>> };
}

export async function getApplication(id: string, user: CurrentUser) {
  const where = user.role === "HR" ? await hrJobAccessFilter(user.id) : applicationScope(user);
  return prisma.jobApplication.findFirst({ where: { id, ...where }, select: listSelect });
}

export async function getApplicationReview(id: string, user: CurrentUser) {
  if (!canReadJobApplications(user)) return null;
  const where = user.role === "HR" ? await hrJobAccessFilter(user.id) : applicationScope(user);
  return prisma.jobApplication.findFirst({
    where: { id, ...where },
    select: {
      ...listSelect,
      payloadEncrypted: true,
      decisions: { orderBy: [{ decidedAt: "desc" }, { id: "desc" }] },
    },
  });
}

/**
 * Every application for the same dispensary that this reviewer may see, so candidates can be compared,
 * and which one (if any) has been selected for it.
 */
export async function getVacancyApplicants(officeId: string, user: CurrentUser) {
  const where = user.role === "HR" ? await hrJobAccessFilter(user.id) : applicationScope(user);
  const [rows, claim] = await Promise.all([
    prisma.jobApplication.findMany({
      where: { ...where, officeId },
      orderBy: { createdAt: "asc" },
      take: 200,
      select: { id: true, fullName: true, status: true, createdAt: true },
    }),
    prisma.jobOfficeClaim.findUnique({ where: { officeId }, select: { applicationId: true } }),
  ]);
  return { rows, selectedId: claim?.applicationId ?? null };
}

export async function getCandidateApplication(id: string, mobile: string) {
  const { hrAssignee: _assignee, ...candidateSelect } = listSelect;
  return prisma.jobApplication.findFirst({ where: { id, mobile }, select: { ...candidateSelect, payloadEncrypted: true } });
}

export const applicationAnswers = (row: { id: string; payloadEncrypted: string }) =>
  JSON.parse(decryptSecret(row.payloadEncrypted, undefined, payloadAad(row.id))) as Omit<ApplicationInput, "decl" | "website">;

export const filesOf = (row: { files: unknown }): ApplicationFile[] => (Array.isArray(row.files) ? (row.files as ApplicationFile[]) : []);

/** Identity and bank scans need the same permission as the same kinds on an employee's record. */
export function canViewFile(user: Pick<CurrentUser, "permissions"> & { role?: string }, f: ApplicationFile): boolean {
  const def = DOCUMENT_DEFS[f.kind];
  if (user.role === "HR" && (f.kind === "ONBOARDING_FORM" || !def || def.identity || def.category === "bank")) return false;
  if (!def?.identity) return true;
  if (!hasPermission(user.permissions, "documents:read_identity")) return false;
  return def.category !== "bank" || hasPermission(user.permissions, "candidates:read_bank");
}

/** Decrypts one file of an application for an authorised request. Null when it is out of scope or not permitted. */
export async function readApplicationFile(id: string, index: number, user: CurrentUser) {
  const row = await getApplication(id, user);
  const file = row ? filesOf(row)[index] : undefined;
  if (!row || !file || !canViewFile(user, file)) return null;
  return { file, bytes: await decryptApplicationFile(id, file), application: row };
}

/**
 * Only applications completed through an OTP-verified link, or sent while signed in to the candidate portal, carry proof
 * that the mobile belongs to the applicant. The public form has no OTP, so a mistyped number must not hand someone
 * else's documents to that number's owner.
 */
export const isMobileVerifiedApplication = (row: { registration: unknown; mobileVerified: boolean }) => row.registration != null || row.mobileVerified;

export async function readCandidateApplicationFile(id: string, index: number, mobile: string) {
  const row = await prisma.jobApplication.findFirst({
    where: { id, mobile, OR: [{ registrationId: { not: null } }, { mobileVerified: true }] }, select: { files: true },
  });
  const file = row ? filesOf(row)[index] : undefined;
  return file ? { file, bytes: await decryptApplicationFile(id, file) } : null;
}

async function decryptApplicationFile(id: string, file: ApplicationFile) {
  const raw = await new LocalFileStorage().get(file.key);
  return decryptBytes(raw, fileAad(id, file.kind, file.sha256));
}

export async function setApplicationStatus(id: string, status: ApplicationStatus, note: string | undefined, user: CurrentUser) {
  if (!canReadJobApplications(user)) return false;
  const hr = user.role === "HR";
  if (hr && status !== "SHORTLISTED" && status !== "SELECTED" && status !== "REJECTED") return false;
  try {
    return await prisma.$transaction(async (tx) => {
      const scope = hr ? await hrJobAccessFilter(user.id, tx) : applicationScope(user);
      const where = { id, ...scope };
      const previous = await tx.jobApplication.findFirst({ where, select: { status: true, officeId: true } });
      if (!previous || previous.status === status) return false;
      if (hr && (previous.status === "SELECTED" || previous.status === "REJECTED")) return false;
      // Selecting fills the dispensary: refuse when another candidate has already been selected for it.
      if (status === "SELECTED" && previous.officeId) {
        const taken = await tx.jobOfficeClaim.findUnique({ where: { officeId: previous.officeId }, select: { applicationId: true } });
        if (taken && taken.applicationId !== id) throw new JobOfficeFilledError();
      }
      const decidedAt = new Date();
      const reason = note ?? null;
      const result = await tx.jobApplication.updateMany({
        where: { ...where, status: previous.status },
        data: { status, reviewNote: reason, reviewedById: user.id, reviewedAt: decidedAt },
      });
      if (!result.count) return false;
      // A racing selection for the same dispensary makes this insert fail (P2002), which rolls the whole move back.
      if (status === "SELECTED" && previous.officeId) {
        await tx.jobOfficeClaim.upsert({ where: { applicationId: id }, create: { officeId: previous.officeId, applicationId: id }, update: {} });
      }
      // Only a selected candidate holds the dispensary: moving them to any other stage makes it vacant again.
      else if (previous.status === "SELECTED") await tx.jobOfficeClaim.deleteMany({ where: { applicationId: id } });
      await tx.jobApplicationDecision.create({
        data: { applicationId: id, previousStatus: previous.status, status, reviewerId: user.id,
          reviewerName: user.name ?? user.username, reviewerRole: user.role, reason, decidedAt },
      });
      return true;
    }, hr ? { isolationLevel: "Serializable" } : undefined);
  } catch (e) {
    // Another candidate was selected for the same dispensary between our check and the insert.
    if ((e as { code?: string }).code === "P2002") throw new JobOfficeFilledError();
    throw e;
  }
}
