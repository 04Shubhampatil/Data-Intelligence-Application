"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { audit } from "@/server/security/audit";
import { rateLimit } from "@/server/security/rate-limit";
import { readUploads } from "@/server/services/onboarding.service";
import { ApplicationDraftChangedError, JobOfficeFilledError, submitApplication } from "@/server/services/job-application.service";
import { deleteDraftFiles, draftFilesOf, linkedApplicationId, missingUploadErrors, ownedRegistration, readDraft, restoreDraftUploads, saveOwnedDraft, type DraftSaveResult } from "@/server/services/application-draft.service";
import { isJobOfficeAvailable } from "@/server/services/job-vacancy.service";
import { linkedApplicationSchema, formToObject } from "@/lib/validation/onboarding";
import { findPosition } from "@/lib/jobs";
import { openOffice } from "@/lib/jobs-offices";
import { candidateSession, setCandidateSession } from "@/server/auth/candidate-session";
import type { EmployeeFormState } from "@/app/(dashboard)/candidates/new/actions";

const validId = (id: string) => /^[a-z0-9]{1,40}$/i.test(id);

export async function saveLinkedDraft(id: string, revision: number, fd: FormData): Promise<DraftSaveResult> {
  const session = await candidateSession();
  if (!session) return { error: "Your session expired. Sign in again before editing." };
  if (!validId(id) || !Number.isSafeInteger(revision) || revision < 0) return { error: "Invalid application." };
  // Sliding expiry: every autosave keeps an active candidate signed in while they work through the long form.
  await setCandidateSession(session.mobile, session.version);
  return saveOwnedDraft(id, session.mobile, revision, fd);
}

export async function submitLinkedApplicationAction(_prev: EmployeeFormState, formData: FormData): Promise<EmployeeFormState> {
  const session = await candidateSession();
  if (!session) return { error: "Your session expired. Sign in again before submitting." };
  const registrationId = String(formData.get("registrationId") ?? "");
  const registration = validId(registrationId) ? await ownedRegistration(registrationId, session.mobile) : null;
  if (!registration?.positionSlug || !registration.officeId) return { error: "This application is no longer editable." };
  if (String(formData.get("website") ?? "") !== "") return { error: "The application could not be submitted." };
  if (formData.get("draftRevision") !== String(registration.draftRevision)) return { error: "The draft changed. Reload to see the latest saved details." };

  const answers = formToObject(formData);
  const { aadhaar } = readDraft(registration);
  if (aadhaar && !String(formData.get("aadhaarNo") ?? "").trim()) answers.aadhaarNo = aadhaar;
  const parsed = linkedApplicationSchema(aadhaar).safeParse(answers);
  const { uploads, fieldErrors: fileErrors } = await readUploads(formData, { requireAll: false });
  const stored = draftFilesOf(registration);
  let allUploads;
  try {
    allUploads = await restoreDraftUploads(registration.id, stored, uploads);
  } catch {
    return { error: "A saved document could not be loaded. Reload the draft and try again." };
  }
  const fieldErrors: Record<string, string> = { ...missingUploadErrors(allUploads), ...fileErrors };
  if (!uploads.some((file) => file.kind === "ONBOARDING_FORM")) fieldErrors["file.ONBOARDING_FORM"] ??= "Generate the form on the review step.";
  if (!parsed.success) {
    for (const issue of parsed.error.issues) fieldErrors[issue.path.join(".")] ??= issue.message;
  }
  if (!parsed.success || Object.keys(fieldErrors).length) {
    return { error: "Some details need attention. The step with the problem is open below.", fieldErrors };
  }
  const input = parsed.data;
  const position = findPosition(registration.positionSlug);
  const office = openOffice(position, registration.officeId);
  if (!position || !office || input.positionSlug !== position.slug || input.officeId !== office.id || input.mobile !== session.mobile) {
    return { error: "This application no longer matches the registered mobile number or selected job." };
  }
  if (!(await isJobOfficeAvailable(office.id))) return { error: "This position has been filled and is no longer accepting applications." };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  if (!rateLimit("linked-apply:" + session.mobile, 12, 60 * 60_000).ok) return { error: "Too many submissions. Please try again in an hour." };
  let saved: { id: string; reference: string };
  try {
    saved = await submitApplication(input, office, allUploads, {
      registrationId, applicationId: linkedApplicationId(registrationId), revision: registration.draftRevision, districtId: registration.districtId,
    });
  } catch (error) {
    if (error instanceof JobOfficeFilledError) return { error: error.message };
    if (error instanceof ApplicationDraftChangedError) return { error: "The draft changed. Reload to see the latest saved details." };
    throw error;
  }
  await deleteDraftFiles(stored);
  await audit("JOB_APPLICATION_SUBMIT", { ip, target: saved.id, metadata: { position: position.slug, office: office.id, registrationId, generatedLink: true } });
  revalidatePath("/candidates/new");
  revalidatePath("/jobs");
  revalidatePath("/");
  revalidatePath("/applications");
  revalidatePath("/applications/hr");
  revalidatePath("/candidate/applications");
  return { ok: true, reference: saved.reference };
}
