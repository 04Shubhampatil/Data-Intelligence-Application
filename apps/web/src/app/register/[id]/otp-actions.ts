"use server";

import { cookies, headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@di/db";
import { rateLimit } from "@/server/security/rate-limit";
import {
  candidateOtpCookieName,
  createCandidateOtpSession,
  CANDIDATE_OTP_TTL_SECONDS,
  issueCandidateOtp,
  TEST_CANDIDATE_OTP,
} from "@/server/services/candidate-otp.service";

export type OtpFormState = { ok?: boolean; message?: string; error?: string } | undefined;

const idSchema = z.string().regex(/^[a-z0-9]{1,40}$/i);

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

async function registrationFor(idValue: FormDataEntryValue | null) {
  const parsedId = idSchema.safeParse(idValue);
  if (!parsedId.success) return null;

  const registration = await prisma.candidateRegistration.findFirst({
    where: { id: parsedId.data, status: "PENDING" },
    select: { id: true, mobile: true, positionSlug: true, officeId: true },
  });
  return registration?.positionSlug && registration.officeId ? registration : null;
}

export async function verifyCandidateOtpAction(_prev: OtpFormState, formData: FormData): Promise<OtpFormState> {
  const registration = await registrationFor(formData.get("registrationId"));
  if (!registration) return { error: "This application link is invalid or has already been used." };

  const ip = await clientIp();
  if (!rateLimit(`candidate-otp-verify:${registration.id}:${ip}`, 8, 60 * 60_000).ok) {
    return { error: "Too many OTP attempts. Please try again later." };
  }

  const otp = String(formData.get("otp") ?? "").trim();
  if (otp !== TEST_CANDIDATE_OTP) return { error: "Incorrect OTP. Please try again." };

  const cookieStore = await cookies();
  cookieStore.set(
    candidateOtpCookieName(registration.id),
    createCandidateOtpSession(registration.id, registration.mobile),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: `/register/${registration.id}`,
      maxAge: CANDIDATE_OTP_TTL_SECONDS,
    },
  );
  return { ok: true };
}

export async function resendCandidateOtpAction(_prev: OtpFormState, formData: FormData): Promise<OtpFormState> {
  const registration = await registrationFor(formData.get("registrationId"));
  if (!registration) return { error: "This application link is invalid or has already been used." };

  const ip = await clientIp();
  if (!rateLimit(`candidate-otp-resend:${registration.id}:${ip}`, 5, 60 * 60_000).ok) {
    return { error: "Too many resend requests. Please try again later." };
  }

  const issued = await issueCandidateOtp(registration.mobile);
  return { ok: true, message: `For testing, use OTP ${issued.testingOtp}.` };
}
