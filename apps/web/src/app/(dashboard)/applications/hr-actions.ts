"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireApplicationReviewer, assignApplicationToHr } from "@/server/services/hr-application-scope";
import { JobOfficeFilledError, setApplicationStatus } from "@/server/services/job-application.service";
import { audit } from "@/server/security/audit";

export type HrActionState = { error?: string; message?: string } | undefined;

const id = z.string().regex(/^[a-z0-9]{1,40}$/i);
const decision = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/),
  status: z.enum(["SHORTLISTED", "SELECTED", "REJECTED"]),
  note: z.string().trim().max(300).optional(),
});
const assignment = z.object({ id, type: z.enum(["draft", "submitted"]), hrId: id.or(z.literal("")) });

function refresh(id: string, kind: "draft" | "submitted") {
  revalidatePath("/applications");
  revalidatePath("/applications/hr");
  revalidatePath(kind === "draft" ? "/applications/drafts/" + id : "/applications/" + id);
  if (kind === "submitted") {
    revalidatePath("/candidate/applications");
    revalidatePath("/candidate/applications/" + id);
    // Selecting a candidate fills the vacancy, so vacancy counts change.
    revalidatePath("/jobs");
    revalidatePath("/");
    revalidatePath("/candidates/new");
  }
}

export async function decideJobApplicationAction(_prev: HrActionState, data: FormData): Promise<HrActionState> {
  const user = await requireApplicationReviewer();
  const parsed = decision.safeParse({ id: data.get("id"), status: data.get("status"), note: data.get("note") || undefined });
  if (!parsed.success) return { error: "Check the decision and keep the reason to 300 characters." };
  const { id, status, note } = parsed.data;
  let changed;
  try {
    changed = await setApplicationStatus(id, status, status === "REJECTED" ? note : undefined, user);
  } catch (error) {
    if (error instanceof JobOfficeFilledError) return { error: "Another candidate has already been selected for this vacancy." };
    if ((error as { code?: string }).code === "P2034") return { error: "The application changed during review. Refresh and try again." };
    throw error;
  }
  if (!changed) return { error: "This application is no longer available for this decision. Refresh and try again." };
  await audit("JOB_APPLICATION_STATUS", { userId: user.id, target: id, metadata: { status } });
  refresh(id, "submitted");
  return {
    message:
      status === "SELECTED"
        ? "Candidate selected."
        : status === "REJECTED"
          ? "Candidate rejected."
          : "Candidate shortlisted.",
  };
}

export async function assignHrAction(_prev: HrActionState, data: FormData): Promise<HrActionState> {
  const user = await requireApplicationReviewer();
  if (user.role !== "SUPER_ADMIN") return { error: "Only Super Admin can assign applications." };
  const parsed = assignment.safeParse({ id: data.get("id"), type: data.get("type"), hrId: data.get("hrId") });
  if (!parsed.success) return { error: "Choose a valid HR user." };
  const { id, type, hrId } = parsed.data;
  let changed;
  try {
    changed = await assignApplicationToHr(user, type, id, hrId || null);
  } catch (error) {
    if ((error as { code?: string }).code === "P2034") return { error: "The application changed during assignment. Refresh and try again." };
    throw error;
  }
  if (!changed) return { error: "The application or HR account changed. Refresh and choose an active HR reviewer." };
  await audit("JOB_APPLICATION_ASSIGN", { userId: user.id, target: id, metadata: { type, hrAssigneeId: hrId || null } });
  refresh(id, type);
  return { message: hrId ? "Application assigned." : "Assignment removed." };
}
