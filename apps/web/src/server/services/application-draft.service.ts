import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { decryptBytes, decryptSecret, DOCUMENT_MIME_EXT, encryptBytes, encryptSecret, LocalFileStorage, sha256Hex } from "@di/core";
import { prisma, Prisma } from "@di/db";
import { applicantFields, REQUIRED_UPLOADS } from "@/lib/validation/onboarding";
import { applicationProgress, draftFields, NO_PROGRESS } from "@/lib/validation/application-progress";
import { readUploads, type Upload } from "./onboarding.service";
import type { ApplicationFile } from "./job-application.service";
import type { CurrentUser } from "@/server/auth/session";
import { isScoped } from "@/server/auth/scope";

export const linkedApplicationId = (registrationId: string) => createHash("sha256").update("linked-application:" + registrationId).digest("hex").slice(0, 24);

export const registrationLookup = {
  positionSlug: { not: null }, officeId: { not: null },
} satisfies Prisma.CandidateRegistrationWhereInput;

export const applicationOrg = {
  departmentHead: { select: { name: true } },
  department: { select: { name: true } },
  subProject: { select: { name: true } },
  designation: { select: { name: true } },
} satisfies Prisma.CandidateRegistrationInclude;

export function adminRegistrationScope(user: Pick<CurrentUser, "districtScopeIds">): Prisma.CandidateRegistrationWhereInput {
  return isScoped(user) ? { districtId: { in: user.districtScopeIds } } : {};
}

type DraftData = { fields: Record<string, string>; aadhaar?: string };
export const uploadField = ({ kind, slot }: Pick<ApplicationFile, "kind" | "slot">) => {
  if (kind === "OTHER_CERTIFICATE" || kind === "EXPERIENCE_LETTER") return "file." + kind + "." + slot;
  return "file." + kind;
};
const dataAad = (id: string) => "application-draft:" + id;
const fileAad = (id: string, file: ApplicationFile) => "application-draft-file:" + id + ":" + file.kind + ":" + file.slot + ":" + file.sha256;

export const readDraft = (row: { id: string; draftEncrypted: string | null }): DraftData => row.draftEncrypted
  ? JSON.parse(decryptSecret(row.draftEncrypted, undefined, dataAad(row.id))) as DraftData
  : { fields: {} };
export const draftFilesOf = (row: { draftFiles: Prisma.JsonValue | null }) => Array.isArray(row.draftFiles) ? row.draftFiles as unknown as ApplicationFile[] : [];

export function draftProgress(row: { id: string; draftEncrypted: string | null; draftFiles: Prisma.JsonValue | null; mobile: string; positionSlug: string | null; officeId: string | null }) {
  if (!row.draftEncrypted || !row.positionSlug || !row.officeId) return NO_PROGRESS;
  const draft = readDraft(row);
  return applicationProgress(draft.fields, draftFilesOf(row).map(uploadField), draft.aadhaar, { mobile: row.mobile, officeId: row.officeId, positionSlug: row.positionSlug });
}

export async function ownedRegistration(id: string, mobile: string) {
  return prisma.candidateRegistration.findFirst({ where: { id, mobile, status: "PENDING", ...registrationLookup } });
}

export async function deleteDraftFiles(files: ApplicationFile[]) {
  const storage = new LocalFileStorage();
  await Promise.all(files.map((file) => storage.delete(file.key).catch(() => undefined)));
}

async function storeDraftFiles(id: string, uploads: Upload[], files: ApplicationFile[]) {
  const storage = new LocalFileStorage();
  for (const upload of uploads) {
    const { kind, slot, mime, name, bytes } = upload;
    const sha256 = sha256Hex(bytes);
    const key = "application-drafts/" + id + "/" + randomUUID() + "." + DOCUMENT_MIME_EXT[mime];
    const file = { kind, slot, name, mime, key, sha256, size: bytes.byteLength };
    files.push(file);
    await storage.put(key, encryptBytes(bytes, fileAad(id, file)));
  }
}

/** One file per upload field: if a request carries several for the same field, the last one wins. */
const latestPerField = (uploads: Upload[]) => [...new Map(uploads.map((u) => [uploadField(u), u])).values()];

// A full application has a few hundred short answers; anything far beyond that is not a real form.
const MAX_DRAFT_FIELDS = 600;
const MAX_DRAFT_BYTES = 128 * 1024;

export type DraftSaveResult ={ revision: number; percent: number; files: Record<string, string>; aadhaar?: string; uploadErrors: Record<string, string> } | { error: string };

export async function saveOwnedDraft(id: string, mobile: string, revision: number, fd: FormData): Promise<DraftSaveResult> {
  const row = await ownedRegistration(id, mobile);
  if (!row || !row.officeId || !row.positionSlug) return { error: "This application is no longer editable." };
  const conflict = { error: "This application changed in another tab. Reload to see the latest saved details." };
  if (row.draftRevision !== revision) return conflict;

  const previous = readDraft(row);
  const existingFiles = draftFilesOf(row);
  const fields = draftFields(fd);
  fields.mobile = row.mobile;
  if (Object.keys(fields).length > MAX_DRAFT_FIELDS || Buffer.byteLength(JSON.stringify(fields)) > MAX_DRAFT_BYTES) {
    return { error: "This draft is too large to save. Remove unusual extra entries and try again." };
  }
  const rawAadhaar = fd.get("aadhaarNo");
  const checked = applicantFields.aadhaarNo.safeParse(rawAadhaar);
  const aadhaar = typeof rawAadhaar === "string" && rawAadhaar.trim() ? (checked.success ? checked.data : undefined) : previous.aadhaar;
  fd.delete("file.ONBOARDING_FORM");
  const { uploads: received, fieldErrors } = await readUploads(fd, { requireAll: false });
  const uploads = latestPerField(received);
  const removed = new Set(fd.getAll("removeFile"));
  const newFiles: ApplicationFile[] = [];
  let files = existingFiles;
  try {
    await storeDraftFiles(id, uploads, newFiles);
    const replacements = new Set(newFiles.map(uploadField));
    files = [...existingFiles.filter((file) => !removed.has(uploadField(file)) && !replacements.has(uploadField(file))), ...newFiles];
    const updated = await prisma.candidateRegistration.updateMany({
      where: { id, mobile, status: "PENDING", draftRevision: revision },
      data: {
        draftEncrypted: encryptSecret(JSON.stringify({ fields, aadhaar }), undefined, dataAad(id)),
        draftFiles: files as unknown as Prisma.InputJsonValue,
        draftRevision: { increment: 1 },
        lastActivityAt: new Date(),
      },
    });
    if (!updated.count) {
      await deleteDraftFiles(newFiles);
      return conflict;
    }
  } catch (error) {
    await deleteDraftFiles(newFiles);
    throw error;
  }

  await deleteDraftFiles(existingFiles.filter((file) => !files.includes(file)));
  const progress = applicationProgress(fields, files.map(uploadField), aadhaar, { mobile, officeId: row.officeId, positionSlug: row.positionSlug });
  return { revision: revision + 1, percent: progress.percent, aadhaar, files: Object.fromEntries(files.map((file) => [uploadField(file), file.name])), uploadErrors: fieldErrors };
}

export async function restoreDraftUploads(id: string, stored: ApplicationFile[], received: Upload[]) {
  const storage = new LocalFileStorage();
  const uploads = latestPerField(received);
  const fields = new Set(uploads.map(uploadField));
  const restored = await Promise.all(stored.filter((file) => !fields.has(uploadField(file))).map(async (file) => ({
    kind: file.kind, slot: file.slot, name: file.name, mime: file.mime,
    bytes: decryptBytes(await storage.get(file.key), fileAad(id, file)),
  })));
  return [...uploads, ...restored];
}

export function missingUploadErrors(uploads: Upload[]) {
  return Object.fromEntries(REQUIRED_UPLOADS.filter((kind) => !uploads.some((upload) => upload.kind === kind))
    .map((kind) => ["file." + kind, "Upload the required document"]));
}
