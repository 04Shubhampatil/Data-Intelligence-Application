"use server";

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@di/db";
import { audit } from "@/server/security/audit";
import { rateLimit } from "@/server/security/rate-limit";
import { readUploads } from "@/server/services/onboarding.service";
import { findApplication, JobOfficeFilledError, submitApplication } from "@/server/services/job-application.service";
import { isJobOfficeAvailable } from "@/server/services/job-vacancy.service";
import { applicationSchema, formToObject } from "@/lib/validation/onboarding";
import { findPosition } from "@/lib/jobs";
import { openOffice } from "@/lib/jobs-offices";
import type { EmployeeFormState } from "@/app/(dashboard)/candidates/new/actions";
import { candidateOtpCookieName, isCandidateOtpSessionValid } from "@/server/services/candidate-otp.service";

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function submitLinkedApplicationAction(_prev: EmployeeFormState, formData: FormData): Promise<EmployeeFormState> {
  const ip = await clientIp();
  if (!rateLimit(`linked-apply:ip:${ip}`, 6, 60 * 60_000).ok) return { error: "Too many applications from this connection. Please try again in an hour." };
  if (String(formData.get("website") ?? "") !== "") return { ok: true };

  const registrationId = String(formData.get("registrationId") ?? "");
  if (!/^[a-z0-9]{1,40}$/i.test(registrationId)) return { error: "This application link is invalid or has already been used." };
  const registration = await prisma.candidateRegistration.findFirst({
    where: { id: registrationId, status: "PENDING" },
    select: { id: true, positionSlug: true, officeId: true, mobile: true },
  });
  if (!registration?.positionSlug || !registration.officeId) return { error: "This application link is invalid or has already been used." };
  const cookieStore = await cookies();
  if (!isCandidateOtpSessionValid(cookieStore.get(candidateOtpCookieName(registration.id))?.value, registration.id, registration.mobile)) {
    return { error: "Verify your mobile number before submitting the application." };
  }

  const parsed = applicationSchema.safeParse(formToObject(formData));
  const { uploads, fieldErrors: fileErrors } = await readUploads(formData);
  if (!parsed.success || Object.keys(fileErrors).length) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.success ? [] : parsed.error.issues) fieldErrors[issue.path.join(".")] ??= issue.message;
    Object.assign(fieldErrors, fileErrors);
    return { error: "Some details need attention. The step with the problem is open below.", fieldErrors };
  }
  const input = parsed.data;
  const position = findPosition(registration.positionSlug);
  const office = openOffice(position, registration.officeId);
  if (!position || !office || input.positionSlug !== position.slug || input.officeId !== office.id) {
    return { error: "This application link no longer matches the selected job position." };
  }
  if (!(await isJobOfficeAvailable(office.id))) return { error: "This position has been filled and is no longer accepting applications." };
  if (input.mobile !== registration.mobile) {
    return { error: "The mobile number must match the number entered by the administrator.", fieldErrors: { mobile: "Mobile number does not match the registration" } };
  }
  if (await findApplication(position.slug, input.mobile)) return { error: "An application already exists for this post and mobile number.", fieldErrors: { mobile: "Already applied for this post" } };

  let saved: { id: string; reference: string };
  try {
    saved = await submitApplication(input, office, uploads);
  } catch (e) {
    if (e instanceof JobOfficeFilledError) return { error: e.message };
    if ((e as { code?: string }).code === "P2002") {
      return { error: "An application already exists for this post and mobile number.", fieldErrors: { mobile: "Already applied for this post" } };
    }
    throw e;
  }
  const updated = await prisma.candidateRegistration.updateMany({
    where: { id: registration.id, status: "PENDING" },
    data: { status: "APPROVED", reviewedAt: new Date(), reviewNote: "Completed through admin-generated application link" },
  });
  if (updated.count !== 1) return { error: "This application link was already used." };

  await audit("JOB_APPLICATION_SUBMIT", { ip, target: saved.id, metadata: { position: position.slug, office: office.id, registrationId: registration.id, generatedLink: true } });
  cookieStore.delete(candidateOtpCookieName(registration.id));
  revalidatePath("/applications");
  revalidatePath("/registrations");
  revalidatePath("/jobs");
  revalidatePath("/candidates/new");
  revalidatePath("/");
  return { ok: true, reference: saved.reference };
}
