import "server-only";
import { randomBytes } from "node:crypto";
import { decryptBytes, DOCUMENT_DEFS, DOCUMENT_MIME_EXT, encryptBytes, encryptSecret, LocalFileStorage, sha256Hex, type DocumentKind } from "@di/core";
import { prisma, type Prisma } from "@di/db";
import type { CurrentUser } from "@/server/auth/session";
import { isScoped } from "@/server/auth/scope";
import { hasPermission } from "@/lib/rbac";
import { findPosition, type ApplicationStatus } from "@/lib/jobs";
import type { Office } from "@/lib/jobs-offices";
import type { ApplicationInput } from "@/lib/validation/onboarding";
import type { Upload } from "./onboarding.service";

/** One stored file of an application, as kept in JobApplication.files. */
export type ApplicationFile = { kind: DocumentKind; slot: number; name: string; mime: string; size: number; sha256: string; key: string };
export class JobOfficeFilledError extends Error {
  constructor() {
    super("This position has already been filled.");
    this.name = "JobOfficeFilledError";
  }
}

const payloadAad = (id: string) => `di-application:${id}`;
const fileAad = (id: string, kind: string, sha256: string) => `di-application-file:${id}:${kind}:${sha256}`;

/** The app's district for a post, by name. Null when the district is not in the lookup table. */
async function districtIdFor(dbName: string): Promise<string | null> {
  const d = await prisma.district.findUnique({ where: { name: dbName }, select: { id: true } });
  return d?.id ?? null;
}

export async function findApplication(positionSlug: string, mobile: string) {
  return prisma.jobApplication.findUnique({ where: { positionSlug_mobile: { positionSlug, mobile } }, select: { id: true } });
}

/**
 * Stores a public application. Every file is AES-256-GCM encrypted in private storage and the answers are
 * encrypted into the row; both are bound to this application's id, so neither can be moved to another row.
 * The full Aadhaar number never reaches this function (the form schema keeps only the last 4 digits).
 */
export async function submitApplication(input: ApplicationInput, office: Office, uploads: Upload[]): Promise<{ id: string; reference: string }> {
  const position = findPosition(input.positionSlug);
  if (!position || office.positionSlug !== position.slug) throw new Error("Unknown post");
  const id = randomBytes(12).toString("hex");
  const storage = new LocalFileStorage();
  const files: ApplicationFile[] = [];
  try {
    for (const u of uploads) {
      const sha = sha256Hex(u.bytes);
      const key = `applications/${id}/${u.kind}-${u.slot}-${sha.slice(0, 16)}.${DOCUMENT_MIME_EXT[u.mime]}`;
      await storage.put(key, encryptBytes(u.bytes, fileAad(id, u.kind, sha)));
      files.push({ kind: u.kind, slot: u.slot, name: u.name, mime: u.mime, size: u.bytes.byteLength, sha256: sha, key });
    }
    const { website: _honeypot, decl: _raw, ...answers } = input;
    const districtId = await districtIdFor(position.dbName);
    await prisma.$transaction(async (tx) => {
      await tx.jobApplication.create({
        data: {
          id,
          positionSlug: position.slug,
          districtId,
          fullName: [input.firstName, input.lastName].join(" ").replace(/\s+/g, " ").trim().slice(0, 150),
          mobile: input.mobile,
          taluka: office.taluka,
          officeId: office.id,
          office: office.name,
          payloadEncrypted: encryptSecret(JSON.stringify(answers), undefined, payloadAad(id)),
          files: files as unknown as Prisma.InputJsonValue,
        },
      });
      await tx.jobOfficeClaim.create({ data: { officeId: office.id, applicationId: id } });
    });
  } catch (e) {
    // Don't leave orphaned files behind when the row could not be written (e.g. a duplicate).
    await Promise.all(files.map((f) => storage.delete(f.key).catch(() => undefined)));
    if ((e as { code?: string }).code === "P2002") {
      const claim = await prisma.jobOfficeClaim.findUnique({ where: { officeId: office.id }, select: { officeId: true } });
      if (claim) throw new JobOfficeFilledError();
    }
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
  district: { select: { name: true } },
} satisfies Prisma.JobApplicationSelect;

export async function listApplications(user: CurrentUser, status: ApplicationStatus) {
  const where = applicationScope(user);
  const [rows, counts] = await Promise.all([
    prisma.jobApplication.findMany({ where: { ...where, status }, orderBy: { createdAt: "desc" }, take: 200, select: listSelect }),
    prisma.jobApplication.groupBy({ by: ["status"], where, _count: { _all: true } }),
  ]);
  return { rows, counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Partial<Record<ApplicationStatus, number>> };
}

export async function getApplication(id: string, user: CurrentUser) {
  return prisma.jobApplication.findFirst({ where: { id, ...applicationScope(user) }, select: listSelect });
}

export const filesOf = (row: { files: unknown }): ApplicationFile[] => (Array.isArray(row.files) ? (row.files as ApplicationFile[]) : []);

/** Identity and bank scans need the same permission as the same kinds on an employee's record. */
export function canViewFile(user: Pick<CurrentUser, "permissions">, f: ApplicationFile): boolean {
  const def = DOCUMENT_DEFS[f.kind];
  if (!def?.identity) return true;
  if (!hasPermission(user.permissions, "documents:read_identity")) return false;
  return def.category !== "bank" || hasPermission(user.permissions, "candidates:read_bank");
}

/** Decrypts one file of an application for an authorised request. Null when it is out of scope or not permitted. */
export async function readApplicationFile(id: string, index: number, user: CurrentUser) {
  const row = await getApplication(id, user);
  const file = row ? filesOf(row)[index] : undefined;
  if (!row || !file || !canViewFile(user, file)) return null;
  const raw = await new LocalFileStorage().get(file.key);
  return { file, bytes: decryptBytes(raw, fileAad(id, file.kind, file.sha256)), application: row };
}

export async function setApplicationStatus(id: string, status: ApplicationStatus, note: string | undefined, user: CurrentUser) {
  const r = await prisma.jobApplication.updateMany({
    where: { id, ...applicationScope(user) },
    data: { status, reviewNote: note ?? null, reviewedById: user.id, reviewedAt: new Date() },
  });
  return r.count > 0;
}
