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
});
