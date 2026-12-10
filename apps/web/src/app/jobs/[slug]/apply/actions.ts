"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { rateLimit } from "@/server/security/rate-limit";
import { audit } from "@/server/security/audit";
import { readUploads } from "@/server/services/onboarding.service";
import { findApplication, JobOfficeFilledError, submitApplication } from "@/server/services/job-application.service";
import { isJobOfficeAvailable } from "@/server/services/job-vacancy.service";
import { applicationSchema, formToObject } from "@/lib/validation/onboarding";
import { findPosition } from "@/lib/jobs";
import { openOffice } from "@/lib/jobs-offices";
import type { EmployeeFormState } from "@/app/(dashboard)/candidates/new/actions";
import { candidateSession } from "@/server/auth/candidate-session";

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

const DUPLICATE = "We already have an application for this post from this mobile number. You don't need to apply again.";

/**
 * Public, unauthenticated: a job application for one post. Nothing is created in Resource Records —
 * the application waits in /applications for the recruitment office. Rate-limited per connection and per number.
 */
export async function applyAction(_prev: EmployeeFormState, formData: FormData): Promise<EmployeeFormState> {
  const ip = await clientIp();
  if (!rateLimit(`apply:ip:${ip}`, 6, 60 * 60_000).ok) return { error: "Too many applications from this connection. Please try again in an hour." };

  // Honeypot filled: pretend success and store nothing.
  if (String(formData.get("website") ?? "") !== "") return { ok: true };

  // Signed in to the candidate portal: the application always goes to the OTP-verified mobile, whatever was typed.
  const session = await candidateSession();
  const answers = formToObject(formData);
  if (session) answers.mobile = session.mobile;
  const parsed = applicationSchema.safeParse(answers);
  const { uploads, fieldErrors: fileErrors } = await readUploads(formData);
  if (!parsed.success || Object.keys(fileErrors).length) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.success ? [] : parsed.error.issues) fieldErrors[i.path.join(".")] ??= i.message;
    Object.assign(fieldErrors, fileErrors);
    const first = parsed.success ? Object.values(fileErrors)[0] : parsed.error.issues[0]?.message;
    return { error: `${first ?? "Some details need attention"}. The step with the problem is open below.`, fieldErrors };
  }
  const input = parsed.data;

  const position = findPosition(input.positionSlug);
  const office = openOffice(position, input.officeId);
  if (!position || !office) return { error: "This position is not open for applications any more. Please choose another one on the jobs page." };
  if (!(await isJobOfficeAvailable(office.id))) return { error: "This position has been filled. Please choose another one on the jobs page." };
  if (!rateLimit(`apply:mobile:${input.mobile}`, 4, 24 * 60 * 60_000).ok) return { error: "This mobile number was used too many times today. Please try again tomorrow." };
  if (await findApplication(position.slug, input.mobile)) return { error: DUPLICATE, fieldErrors: { mobile: "Already applied for this post" } };

  let saved: { id: string; reference: string };
  try {
    saved = await submitApplication(input, office, uploads, undefined, !!session);
  } catch (e) {
    if (e instanceof JobOfficeFilledError) return { error: e.message };
    if ((e as { code?: string }).code === "P2002") return { error: DUPLICATE, fieldErrors: { mobile: "Already applied for this post" } };
    throw e;
  }
  await audit("JOB_APPLICATION_SUBMIT", { target: saved.id, ip, metadata: { position: position.slug, office: office.id, documents: uploads.length } });
  revalidatePath("/candidates/new");
  revalidatePath("/jobs");
  revalidatePath("/");
  revalidatePath("/applications");
  revalidatePath("/applications/hr");
  revalidatePath("/candidate");
  revalidatePath("/candidate/applications");
  return { ok: true, reference: saved.reference };
}
