import "server-only";
import { cookies } from "next/headers";
import { prisma } from "@di/db";
import { withBase } from "@/lib/base-path";
import { CANDIDATE_OTP_TTL_SECONDS, createCandidateOtpSession, isCandidateOtpSessionValid } from "@/server/services/candidate-otp.service";

export const CANDIDATE_SESSION_COOKIE = "candidate-session";
const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: withBase("/") } as const;
const scope = (version: number) => `account:${version}`;

export async function setCandidateSession(mobile: string, version: number) {
  (await cookies()).set(CANDIDATE_SESSION_COOKIE, `${mobile}:${version}:${createCandidateOtpSession(scope(version), mobile)}`, {
    ...cookieOptions, maxAge: CANDIDATE_OTP_TTL_SECONDS,
  });
}

export async function candidateSession() {
  const value = (await cookies()).get(CANDIDATE_SESSION_COOKIE)?.value;
  const [mobile, versionText, token, extra] = value?.split(":") ?? [];
  if (!mobile || !/^[6-9]\d{9}$/.test(mobile) || !versionText || !/^\d{1,10}$/.test(versionText) || !token || extra !== undefined) return null;
  const version = Number(versionText);
  if (!isCandidateOtpSessionValid(token, scope(version), mobile)) return null;
  const account = await prisma.candidateAccount.findUnique({ where: { mobile }, select: { sessionVersion: true } });
  return account?.sessionVersion === version ? { mobile, version } : null;
}

export async function clearCandidateSession() {
  const session = await candidateSession();
  if (session) {
    await prisma.candidateAccount.updateMany({
      where: { mobile: session.mobile, sessionVersion: session.version },
      data: { sessionVersion: { increment: 1 } },
    });
  }
  (await cookies()).set(CANDIDATE_SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}
