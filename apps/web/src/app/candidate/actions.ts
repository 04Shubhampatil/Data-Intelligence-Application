"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@di/db";
import { clearCandidateSession, setCandidateSession } from "@/server/auth/candidate-session";
import { isRateLimited, rateLimit } from "@/server/security/rate-limit";
import { issueCandidateOtp, otpChallengeHash, verifyCandidateChallenge } from "@/server/services/candidate-otp.service";

export type LoginState = { sent?: boolean; mobile?: string; message?: string; error?: string } | undefined;

const mobileSchema = z.string().trim().regex(/^[6-9]\d{9}$/);
const registrationSchema = z.string().regex(/^[a-z0-9]{1,40}$/i);

async function target(fd: FormData) {
  const invitation = fd.get("registrationId");
  if (invitation) {
    const id = registrationSchema.safeParse(invitation);
    if (!id.success) return null;
    const registration = await prisma.candidateRegistration.findFirst({
      where: { id: id.data, status: "PENDING", positionSlug: { not: null }, officeId: { not: null } },
      select: { id: true, mobile: true },
    });
    return registration ? { mobile: registration.mobile, registrationId: registration.id } : null;
  }
  const mobile = mobileSchema.safeParse(fd.get("mobile"));
  return mobile.success ? { mobile: mobile.data, registrationId: null } : null;
}

async function limit(key: string, max: number) {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return rateLimit(`candidate-login:${key}:${ip}`, max, 60 * 60_000).ok;
}

// Per-mobile caps on top of the per-IP ones, so rotating IP addresses cannot be used to guess one person's OTP.
const SENDS_PER_MOBILE_PER_HOUR = 5;
const FAILED_VERIFIES_PER_MOBILE_PER_HOUR = 10;
const NEW_ACCOUNTS_PER_IP_PER_HOUR = 10;

export async function sendLoginOtp(_prev: LoginState, fd: FormData): Promise<LoginState> {
  if (!(await limit("send", 25))) return { error: "Too many requests. Please try again later." };
  const login = await target(fd);
  if (!login) return { error: "Enter a valid 10-digit mobile number or open a valid application link." };
  const { mobile, registrationId } = login;
  // Always the same reply (sent, cooling down, or delivery failed), so the form reveals nothing about a number.
  const result = { sent: true, mobile: registrationId ? undefined : mobile, message: "An OTP has been sent to this mobile number." };
  if (!rateLimit(`candidate-otp:send:${mobile}`, SENDS_PER_MOBILE_PER_HOUR, 60 * 60_000).ok) return result;
  // Any valid mobile may sign in: the first OTP request creates the account. New numbers are capped per connection,
  // so the form cannot be used to send SMS to large numbers of strangers.
  const account = await prisma.candidateAccount.findUnique({ where: { mobile }, select: { mobile: true } });
  if (!account) {
    if (!(await limit("new-account", NEW_ACCOUNTS_PER_IP_PER_HOUR))) return { error: "Too many requests. Please try again later." };
    await prisma.candidateAccount.createMany({ data: [{ mobile }], skipDuplicates: true });
  }
  const now = new Date();
  const issuedAt = await prisma.candidateAccount.updateMany({
    where: { mobile, OR: [{ otpIssuedAt: null }, { otpIssuedAt: { lte: new Date(now.getTime() - 60_000) } }] },
    data: { otpIssuedAt: now, otpHash: null, otpExpiresAt: null, otpAttempts: 0 },
  });
  if (!issuedAt.count) return result;

  try {
    const { code, testingOtp } = await issueCandidateOtp(mobile);
    const expiresAt = new Date(now.getTime() + 5 * 60_000);
    await prisma.candidateAccount.updateMany({
      where: { mobile, otpIssuedAt: now },
      data: { otpHash: otpChallengeHash(mobile, code, expiresAt), otpExpiresAt: expiresAt },
    });
    return testingOtp ? { ...result, message: `Testing OTP: ${testingOtp}` } : result;
  } catch (e) {
    await prisma.candidateAccount.updateMany({ where: { mobile, otpIssuedAt: now }, data: { otpIssuedAt: null } });
    console.error("[candidate-otp] delivery failed:", e instanceof Error ? e.message : e);
    return result;
  }
}

export async function verifyLoginOtp(_prev: LoginState, fd: FormData): Promise<LoginState> {
  if (!(await limit("verify", 40))) return { error: "Too many attempts. Please try again later." };
  const login = await target(fd);
  const code = z.string().trim().regex(/^\d{4,6}$/).safeParse(fd.get("otp"));
  if (!login || !code.success) return { error: "Enter a valid mobile number and OTP." };
  const failures = `candidate-otp:verify-fail:${login.mobile}`;
  if (isRateLimited(failures, FAILED_VERIFIES_PER_MOBILE_PER_HOUR)) {
    return { error: "Too many attempts. Please try again later." };
  }
  const version = await verifyCandidateChallenge(login.mobile, code.data);
  if (version === null) {
    rateLimit(failures, FAILED_VERIFIES_PER_MOBILE_PER_HOUR, 60 * 60_000);
    return { error: "The OTP is invalid or expired. Request a new code to continue." };
  }
  await setCandidateSession(login.mobile, version);
  // Drop every page the browser cached for the previous person on this device (shared phones, cyber cafés).
  revalidatePath("/", "layout");
  redirect(login.registrationId ? `/register/${login.registrationId}` : "/candidate");
}

export async function candidateLogout() {
  await clearCandidateSession();
  revalidatePath("/", "layout");
  redirect("/candidate/login");
}
