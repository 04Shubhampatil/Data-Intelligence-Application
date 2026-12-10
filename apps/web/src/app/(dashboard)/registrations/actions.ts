"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@di/db";
import { requireUser } from "@/server/auth/session";
import { audit } from "@/server/security/audit";

const schema = z.object({ id: z.string().regex(/^[a-z0-9]{1,40}$/i), note: z.string().trim().max(300).optional() });

export async function rejectRegistrationAction(formData: FormData): Promise<void> {
  const user = await requireUser("candidates:create");
  const parsed = schema.safeParse({ id: formData.get("id"), note: formData.get("note") || undefined });
  if (!parsed.success) return;
  const r = await prisma.candidateRegistration.updateMany({
    where: { id: parsed.data.id, status: "PENDING" },
    data: { status: "REJECTED", reviewNote: parsed.data.note ?? null, reviewedById: user.id, reviewedAt: new Date() },
  });
  if (r.count) await audit("REGISTRATION_REJECT", { userId: user.id, target: parsed.data.id });
  revalidatePath("/registrations");
  revalidatePath("/applications");
  revalidatePath("/applications/hr");
}
