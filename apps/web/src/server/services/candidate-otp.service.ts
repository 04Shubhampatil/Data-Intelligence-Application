import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export const TEST_CANDIDATE_OTP = "1234";
export const CANDIDATE_OTP_TTL_SECONDS = 30 * 60;

function signingKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return secret;
}

function signature(registrationId: string, mobile: string, expiresAt: number) {
  return createHmac("sha256", signingKey())
    .update(`${registrationId}|${mobile}|${expiresAt}`)
    .digest("base64url");
}

export function candidateOtpCookieName(registrationId: string) {
  return `candidate-otp-${registrationId}`;
}

export function createCandidateOtpSession(registrationId: string, mobile: string, now = Date.now()) {
  const expiresAt = Math.floor(now / 1000) + CANDIDATE_OTP_TTL_SECONDS;
  return `${expiresAt}.${signature(registrationId, mobile, expiresAt)}`;
}

export function isCandidateOtpSessionValid(
  token: string | undefined,
  registrationId: string,
  mobile: string,
  now = Date.now(),
) {
  if (!token) return false;
  const [expiresText, suppliedSignature, extra] = token.split(".");
  if (!expiresText || !suppliedSignature || extra !== undefined || !/^\d{1,12}$/.test(expiresText)) return false;

  const expiresAt = Number(expiresText);
  if (!Number.isSafeInteger(expiresAt) || expiresAt * 1000 <= now) return false;
  const expected = Buffer.from(signature(registrationId, mobile, expiresAt));
  const supplied = Buffer.from(suppliedSignature);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

/**
 * OTP delivery adapter. The testing implementation deliberately sends nothing;
 * replace this body with the SMS gateway while keeping callers unchanged.
 */
export async function issueCandidateOtp(_mobile: string) {
  return { testingOtp: TEST_CANDIDATE_OTP };
}
