"use server";

import { headers } from "next/headers";
import { prisma } from "@di/db";
import { rateLimit } from "@/server/security/rate-limit";
import { audit } from "@/server/security/audit";
import { checkOrgChoice } from "@/server/services/onboarding.service";
import { registrationSchema } from "@/lib/validation/onboarding";

export type RegisterState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> } | undefined;

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/**
 * Public, unauthenticated. No OTP yet (decided 2026-12-02): every submission waits for an admin to
 * review it in /registrations, and nothing is created until then. Rate-limited per IP and per number.
 */
export async function registerAction(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  const ip = await clientIp();
  if (!rateLimit(`register:ip:${ip}`, 5, 60 * 60_000).ok) return { error: "Too many registrations from this connection. Please try again in an hour." };

  const parsed = registrationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    if (fieldErrors.website) return { ok: true }; // honeypot filled: pretend success, store nothing
    return { error: "Please check the highlighted fields.", fieldErrors };
  }
  const { website: _hp, ...data } = parsed.data;
  if (!rateLimit(`register:mobile:${data.mobile}`, 3, 24 * 60 * 60_000).ok) return { error: "This mobile number was used too many times today." };

  const orgError = await checkOrgChoice(data);
  if (orgError) return { error: orgError };

  const [pending, existing] = await Promise.all([
    prisma.candidateRegistration.findFirst({ where: { mobile: data.mobile, status: "PENDING" }, select: { id: true } }),
    prisma.candidateProfile.findFirst({ where: { mobile: data.mobile, candidate: { isDeletedAtSource: false } }, select: { id: true } }),
  ]);
  // Same answer either way, so the form can't be used to find out who is already registered.
  if (pending || existing) return { ok: true };

  const reg = await prisma.candidateRegistration.create({ data, select: { id: true } });
  await audit("REGISTRATION_SUBMIT", { target: reg.id, ip });
  return { ok: true };
}
