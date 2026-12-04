"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { audit } from "@/server/security/audit";
import { setApplicationStatus } from "@/server/services/job-application.service";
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
  const changed = await setApplicationStatus(parsed.data.id, parsed.data.status, parsed.data.note, user);
  if (changed) await audit("JOB_APPLICATION_STATUS", { userId: user.id, target: parsed.data.id, metadata: { status: parsed.data.status } });
  revalidatePath("/applications");
  revalidatePath(`/applications/${parsed.data.id}`);
}
