import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createCandidateOtpSession,
  isCandidateOtpSessionValid,
  TEST_CANDIDATE_OTP,
} from "@/server/services/candidate-otp.service";

describe("candidate OTP verification sessions", () => {
  const previousSecret = process.env.AUTH_SECRET;

  beforeAll(() => {
    process.env.AUTH_SECRET = "test-secret-test-secret-test-secret";
  });

  afterAll(() => {
    if (previousSecret === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = previousSecret;
  });

  it("uses the fixed testing OTP and binds a short-lived session to the link and mobile", () => {
    const now = Date.UTC(2026, 11, 7, 12);
    const token = createCandidateOtpSession("registration-1", "9876543210", now);

    expect(TEST_CANDIDATE_OTP).toBe("1234");
    expect(isCandidateOtpSessionValid(token, "registration-1", "9876543210", now)).toBe(true);
    expect(isCandidateOtpSessionValid(token, "registration-2", "9876543210", now)).toBe(false);
    expect(isCandidateOtpSessionValid(token, "registration-1", "9876543211", now)).toBe(false);
    expect(isCandidateOtpSessionValid(token, "registration-1", "9876543210", now + 31 * 60_000)).toBe(false);
    expect(isCandidateOtpSessionValid("invalid", "registration-1", "9876543210", now)).toBe(false);
  });

  it("never hands out the fixed test OTP in production, even when CANDIDATE_TEST_OTP=true", async () => {
    const { issueCandidateOtp } = await import("@/server/services/candidate-otp.service");
    const saved = { node: process.env.NODE_ENV, test: process.env.CANDIDATE_TEST_OTP, hook: process.env.CANDIDATE_SMS_WEBHOOK_URL };
    const env = process.env as Record<string, string | undefined>;
    try {
      delete env.CANDIDATE_SMS_WEBHOOK_URL;
      env.CANDIDATE_TEST_OTP = "true";
      env.NODE_ENV = "production";
      await expect(issueCandidateOtp("9876543210")).rejects.toThrow(/not configured/);
      env.CANDIDATE_TEST_OTP_IN_PRODUCTION = "yes";
      await expect(issueCandidateOtp("9876543210")).rejects.toThrow(/not configured/);
      env.NODE_ENV = "test";
      await expect(issueCandidateOtp("9876543210")).resolves.toEqual({ code: TEST_CANDIDATE_OTP, testingOtp: TEST_CANDIDATE_OTP });
    } finally {
      env.NODE_ENV = saved.node;
      delete env.CANDIDATE_TEST_OTP_IN_PRODUCTION;
      if (saved.test === undefined) delete env.CANDIDATE_TEST_OTP; else env.CANDIDATE_TEST_OTP = saved.test;
      if (saved.hook !== undefined) env.CANDIDATE_SMS_WEBHOOK_URL = saved.hook;
    }
  });

  it("allows the test OTP in production only with the explicit CANDIDATE_TEST_OTP_IN_PRODUCTION=true switch", async () => {
    const { issueCandidateOtp } = await import("@/server/services/candidate-otp.service");
    const saved = { node: process.env.NODE_ENV, hook: process.env.CANDIDATE_SMS_WEBHOOK_URL };
    const env = process.env as Record<string, string | undefined>;
    try {
      delete env.CANDIDATE_SMS_WEBHOOK_URL;
      env.NODE_ENV = "production";
      env.CANDIDATE_TEST_OTP_IN_PRODUCTION = "true";
      await expect(issueCandidateOtp("9876543210")).resolves.toEqual({ code: TEST_CANDIDATE_OTP, testingOtp: TEST_CANDIDATE_OTP });
    } finally {
      env.NODE_ENV = saved.node;
      delete env.CANDIDATE_TEST_OTP_IN_PRODUCTION;
      if (saved.hook !== undefined) env.CANDIDATE_SMS_WEBHOOK_URL = saved.hook;
    }
  });
});
