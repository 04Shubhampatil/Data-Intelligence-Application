"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { audit } from "@/server/security/audit";
import { JobOfficeFilledError, setApplicationStatus } from "@/server/services/job-application.service";
import { APPLICATION_STATUSES } from "@/lib/jobs";

const schema = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/),
  status: z.enum(APPLICATION_STATUSES),
  note: z.string().trim().max(300).optional(),
});

/** Moves an application to another stage (shortlist, select, reject, or back to new). District roles: own districts only. */
export async function setApplicationStatusAction(formData: FormData): Promise<void> {
  const user = await requireUser("candidates:create");
  const parsed = schema.safeParse({ id: formData.get("id"), status: formData.get("status"), note: formData.get("note") || undefined });
  if (!parsed.success) return;
  let changed;
  try {
    changed = await setApplicationStatus(parsed.data.id, parsed.data.status, parsed.data.note, user);
  } catch (error) {
    // Another candidate already holds this vacancy: nothing changes.
    if (!(error instanceof JobOfficeFilledError)) throw error;
    changed = false;
  }
  if (changed) await audit("JOB_APPLICATION_STATUS", { userId: user.id, target: parsed.data.id, metadata: { status: parsed.data.status } });
  revalidatePath("/applications");
  revalidatePath("/applications/hr");
  revalidatePath(`/applications/${parsed.data.id}`);
  revalidatePath("/candidate/applications");
  revalidatePath(`/candidate/applications/${parsed.data.id}`);
  // Selecting fills the vacancy and moving a selected candidate to another stage frees it: vacancy counts change.
  revalidatePath("/jobs");
  revalidatePath("/");
  revalidatePath("/candidates/new");
}
