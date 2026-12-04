"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@di/db";
import { requireUser } from "@/server/auth/session";
import { audit } from "@/server/security/audit";
import { checkOrgChoice, createEmployee, findByMobile, readUploads, storeUploads } from "@/server/services/onboarding.service";
import { employeeSchema, formToObject } from "@/lib/validation/onboarding";

export type EmployeeFormState = { ok?: boolean; candidateId?: string; reference?: string; error?: string; fieldErrors?: Record<string, string> } | undefined;

export async function createEmployeeAction(_prev: EmployeeFormState, formData: FormData): Promise<EmployeeFormState> {
  const user = await requireUser("candidates:create");
  const parsed = employeeSchema.safeParse(formToObject(formData));
  const { uploads, fieldErrors: fileErrors } = await readUploads(formData);
  if (!parsed.success || Object.keys(fileErrors).length) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.success ? [] : parsed.error.issues) fieldErrors[i.path.join(".")] ??= i.message;
    Object.assign(fieldErrors, fileErrors);
    const first = parsed.success ? Object.values(fileErrors)[0] : parsed.error.issues[0]?.message;
    return { error: `${first ?? "Some details need attention"}. The step with the problem is open below.`, fieldErrors };
  }
  const input = parsed.data;

  // District roles may only add employees to their own districts.
  if (user.districtScopeIds.length && !user.districtScopeIds.includes(input.districtId)) {
    return { error: "You can only add employees to your own districts.", fieldErrors: { districtId: "Choose one of your districts" } };
  }
  const orgError = await checkOrgChoice(input);
  if (orgError) return { error: orgError };

  const existing = await findByMobile(input.mobile);
  if (existing) {
    return { error: `${existing.candidate.fullName} already uses this mobile number.`, fieldErrors: { mobile: "This mobile number is already registered" } };
  }
  if (input.registrationId) {
    const reg = await prisma.candidateRegistration.findUnique({ where: { id: input.registrationId }, select: { status: true } });
    if (reg?.status !== "PENDING") return { error: "That registration was already handled by someone else." };
  }

  let candidateId: string;
  try {
    candidateId = await createEmployee(input, user, { registrationId: input.registrationId });
  } catch (e) {
    if (e instanceof Error && e.message === "REGISTRATION_TAKEN") return { error: "That registration was already handled by someone else." };
    throw e;
  }
  await storeUploads(candidateId, uploads);
  await audit("CANDIDATE_CREATE", { userId: user.id, target: candidateId, metadata: { fromRegistration: !!input.registrationId, documents: uploads.length } });
  revalidatePath("/candidates");
  revalidatePath("/registrations");
  // The browser downloads the generated form, then opens the new profile.
  return { ok: true, candidateId };
}
