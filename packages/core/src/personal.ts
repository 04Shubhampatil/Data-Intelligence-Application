import { createHash } from "node:crypto";
import { z } from "zod";

/**
 * "Profile & employment" details from the source profile page (approved 2026-11-01).
 *
 * Deliberately NOT part of this shape — never extracted:
 *   portal username/password, Aadhaar number, PAN number, names as on Aadhaar/PAN,
 *   religion, category, caste/sub-caste, caste certificate, mother's maiden name,
 *   disability, salary, EPFO/UAN, bank details, family members' details.
 *
 * Stored encrypted (AES-256-GCM) on CandidateProfile.personalEncrypted; shown only to
 * roles with `candidates:read_personal`; never sent to the AI model or written to exports.
 */
const text = (max = 300) => z.string().trim().min(1).max(max).optional();

export const educationEntrySchema = z
  .object({
    qualification: text(150),
    board: text(200),
    yearOfPassing: text(20),
    marks: text(40),
    // Entered in the app's Add employee form (2026-12-02)
    level: text(40), // 10th / SSC, 12th / HSC, Graduate, Post graduate, Other certificate
    school: text(200),
    location: text(100),
    grade: text(20),
    marksObtained: text(20),
    totalMarks: text(20),
    percentage: text(20),
    studyMode: text(30),
  })
  .strict();

export const employmentEntrySchema = z
  .object({
    employer: text(200),
    designation: text(150),
    fromDate: text(40),
    toDate: text(40),
    reasonForLeaving: text(300),
    experienceLetterSubmitted: text(20),
    exitProcessed: text(20),
    workDescription: text(1000),
    keySkills: text(500),
  })
  .strict();

export const nomineeSchema = z.object({ name: text(150), relationship: text(60), dateOfBirth: text(60), mobile: text(20), gender: text(20) }).strict();

export const domicileSchema = z
  .object({
    placeOfBirth: text(150),
    nativeDistrict: text(100),
    permanentAddress: text(500),
    durationOfStay: text(60),
    schoolingInState: text(100),
    schoolNameLocation: text(300),
    motherTongue: text(60),
    // Entered in the app's Add employee form (2026-12-02)
    state: text(60),
    localBody: text(60),
    criminalCase: text(10),
    policeJurisdiction: text(200),
  })
  .strict();

/** Reporting officer as printed on the profile header card (work contact; shown with the contact permission). */
export const reportingOfficerSchema = z.object({ name: text(150), designation: text(150), district: text(100), phone: text(20) }).strict();

/** Postal address entered in the app's Add employee form (synced profiles use the free-text fields). */
export const postalAddressSchema = z
  .object({ line: text(500), state: text(60), district: text(100), taluka: text(100), pincode: z.string().trim().regex(/^\d{6}$/).optional() })
  .strict();

export const personalDetailsSchema = z
  .object({
    // Entered in the app only (Add employee form, 2026-12-02); never read from the source.
    prefix: text(10),
    nameMarathi: text(150),
    nationality: text(60),
    permanentAddress: postalAddressSchema.optional(),
    correspondenceAddress: postalAddressSchema.optional(),
    fatherOrHusbandName: text(150),
    dateOfBirth: text(40),
    address: text(500),
    pincode: z.string().trim().regex(/^\d{6}$/).optional(),
    alternateContact: text(20),
    bloodGroup: text(10),
    maritalStatus: text(30),
    emergencyContactName: text(150),
    emergencyContactNo: text(20),
    emergencyContactRelationship: text(40),
    languagesKnown: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    socialProfileLink: text(300),
    selfDescription: text(1000),
    /** Declarations ticked on the Add employee form (keys of the accepted statements) and when. */
    declarations: z
      .object({ accepted: z.array(z.string().trim().min(1).max(40)).max(20), uanConsent: text(10), acceptedAt: text(40) })
      .strict()
      .optional(),
    reportingOfficer: reportingOfficerSchema.optional(),
    education: z.array(educationEntrySchema).max(20).default([]),
    employment: z.array(employmentEntrySchema).max(20).default([]),
    domicile: domicileSchema.optional(),
    nominees: z.array(nomineeSchema).max(10).default([]),
  })
  .strict();

export type PersonalDetails = z.infer<typeof personalDetailsSchema>;

/** Stable hash (key-sorted JSON) so an unchanged profile is not re-encrypted on every sync. */
export function personalHash(p: PersonalDetails): string {
  const sort = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(sort) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])])) : v;
  return createHash("sha256").update(JSON.stringify(sort(p))).digest("hex");
}

/** True when nothing worth storing was found (all sections empty). */
export function isEmptyPersonal(p: PersonalDetails): boolean {
  const { education, employment, nominees, ...rest } = p;
  return !education.length && !employment.length && !nominees.length && Object.values(rest).every((v) => v === undefined);
}

/** AAD for the encrypted blob, bound to the candidate so ciphertexts can't be swapped between rows. */
export const personalAad = (candidateId: string) => `di-personal:${candidateId}`;
