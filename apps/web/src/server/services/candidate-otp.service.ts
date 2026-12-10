import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "@di/db";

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

export function otpChallengeHash(mobile: string, code: string, expiresAt: Date) {
  return createHmac("sha256", signingKey())
    .update("candidate-login|" + mobile + "|" + code + "|" + expiresAt.getTime())
    .digest("hex");
}

export async function verifyCandidateChallenge(mobile: string, code: string) {
  const now = new Date();
  const account = await prisma.candidateAccount.findUnique({ where: { mobile } });
  if (!account?.otpHash || !account.otpExpiresAt || account.otpExpiresAt <= now || account.otpAttempts >= 5) return null;
  const expected = otpChallengeHash(mobile, code, account.otpExpiresAt);
  const matched = timingSafeEqual(Buffer.from(account.otpHash), Buffer.from(expected));
  const changed = await prisma.candidateAccount.updateMany({
    where: { mobile, sessionVersion: account.sessionVersion, otpHash: account.otpHash, otpExpiresAt: { gt: now }, otpAttempts: { lt: 5 } },
    data: matched
      ? { otpHash: null, otpExpiresAt: null, otpIssuedAt: null, sessionVersion: { increment: 1 } }
      : { otpAttempts: { increment: 1 } },
  });
  return matched && changed.count ? account.sessionVersion + 1 : null;
}

export async function issueCandidateOtp(mobile: string) {
  const endpoint = process.env.CANDIDATE_SMS_WEBHOOK_URL;
  if (!endpoint) {
    const setting = process.env.CANDIDATE_TEST_OTP;
    // The fixed test code is shown on screen, so anyone could sign in as any number with it. In production it works
    // only with the separate, explicit CANDIDATE_TEST_OTP_IN_PRODUCTION=true (a temporary switch while no SMS
    // gateway is set up); CANDIDATE_TEST_OTP alone never enables it there.
    const production = process.env.NODE_ENV === "production";
    const testAllowed = production
      ? process.env.CANDIDATE_TEST_OTP_IN_PRODUCTION === "true"
      : setting === "true" || (setting !== "false" && process.env.NODE_ENV === "development");
    if (testAllowed) {
      return { code: TEST_CANDIDATE_OTP, testingOtp: TEST_CANDIDATE_OTP };
    }
    throw new Error("Candidate SMS delivery is not configured");
  }
  const url = new URL(endpoint);
  const token = process.env.CANDIDATE_SMS_WEBHOOK_TOKEN;
  if (url.protocol !== "https:" || !token) throw new Error("Candidate SMS requires an HTTPS endpoint and token");
  const code = String(randomInt(100_000, 1_000_000));
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ mobile, otp: code, expiresInSeconds: 300 }),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Candidate SMS request failed");
  return { code };
}
