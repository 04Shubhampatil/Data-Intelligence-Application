/** Document kinds the app knows, their labels, category, sensitivity and default approval. */
export const DOCUMENT_KINDS = [
  "PROFILE_PHOTO", "RESUME", "A_FORM", "SSC_CERTIFICATE", "HSC_CERTIFICATE", "OTHER_CERTIFICATE",
  "AADHAAR_FRONT", "AADHAAR_BACK", "PAN", "BANK_PASSBOOK", "OTHER",
  "VOTER_ID", "PASSPORT", "DRIVING_LICENCE", "RATION_CARD", "RESIDENCE_PROOF", "EXPERIENCE_LETTER",
  "GRADUATION_CERTIFICATE", "POSTGRADUATION_CERTIFICATE",
  // Uploaded in the app's Add employee form (2026-12-02)
  "MEDICAL_CERTIFICATE", "POLICE_VERIFICATION", "TYPING_CERTIFICATE", "APPOINTMENT_LETTER", "RELIEVING_LETTER", "CANCELLED_CHEQUE", "CASTE_CERTIFICATE",
  "ONBOARDING_FORM",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export type DocumentCategory = "photo" | "education" | "employment" | "identity" | "bank" | "other";

/**
 * identity: needs `documents:read_identity` to view, and is stored ENCRYPTED at rest.
 * repeatable: the source can hold several files of this kind (stored as slots 0..n).
 */
export const DOCUMENT_DEFS: Record<DocumentKind, { label: string; category: DocumentCategory; identity: boolean; defaultAllowed: boolean; repeatable?: boolean }> = {
  PROFILE_PHOTO: { label: "Profile photo", category: "photo", identity: false, defaultAllowed: true },
  RESUME: { label: "Resume", category: "employment", identity: false, defaultAllowed: true },
  A_FORM: { label: "A Form", category: "employment", identity: false, defaultAllowed: true },
  SSC_CERTIFICATE: { label: "SSC certificate", category: "education", identity: false, defaultAllowed: true },
  HSC_CERTIFICATE: { label: "HSC certificate", category: "education", identity: false, defaultAllowed: true },
  GRADUATION_CERTIFICATE: { label: "Graduation certificate", category: "education", identity: false, defaultAllowed: true },
  POSTGRADUATION_CERTIFICATE: { label: "Postgraduate certificate", category: "education", identity: false, defaultAllowed: true },
  OTHER_CERTIFICATE: { label: "Other certificate", category: "education", identity: false, defaultAllowed: true, repeatable: true },
  EXPERIENCE_LETTER: { label: "Experience letter", category: "employment", identity: false, defaultAllowed: true, repeatable: true },
  AADHAAR_FRONT: { label: "Aadhaar (front)", category: "identity", identity: true, defaultAllowed: false },
  AADHAAR_BACK: { label: "Aadhaar (back)", category: "identity", identity: true, defaultAllowed: false },
  PAN: { label: "PAN card", category: "identity", identity: true, defaultAllowed: false },
  VOTER_ID: { label: "Voter ID", category: "identity", identity: true, defaultAllowed: false },
  PASSPORT: { label: "Passport", category: "identity", identity: true, defaultAllowed: false },
  DRIVING_LICENCE: { label: "Driving licence", category: "identity", identity: true, defaultAllowed: false },
  RATION_CARD: { label: "Ration card", category: "identity", identity: true, defaultAllowed: false },
  RESIDENCE_PROOF: { label: "Residence proof", category: "identity", identity: true, defaultAllowed: false },
  BANK_PASSBOOK: { label: "Bank passbook", category: "bank", identity: true, defaultAllowed: false },
  OTHER: { label: "Other document", category: "other", identity: false, defaultAllowed: false },
  TYPING_CERTIFICATE: { label: "Typing certificate", category: "education", identity: false, defaultAllowed: false },
  APPOINTMENT_LETTER: { label: "Last employer appointment / offer letter", category: "employment", identity: false, defaultAllowed: false },
  RELIEVING_LETTER: { label: "Last employer relieving letter", category: "employment", identity: false, defaultAllowed: false },
  MEDICAL_CERTIFICATE: { label: "Medical certificate", category: "identity", identity: true, defaultAllowed: false },
  POLICE_VERIFICATION: { label: "Police verification", category: "identity", identity: true, defaultAllowed: false },
  CASTE_CERTIFICATE: { label: "Caste certificate", category: "identity", identity: true, defaultAllowed: false },
  CANCELLED_CHEQUE: { label: "Cancelled cheque", category: "bank", identity: true, defaultAllowed: false },
  /** The candidate's personal details form with the signed declarations, generated when the Add employee form is submitted. */
  ONBOARDING_FORM: { label: "Onboarding form & declarations", category: "identity", identity: true, defaultAllowed: false },
};

export const isDocumentKind = (v: unknown): v is DocumentKind => typeof v === "string" && (DOCUMENT_KINDS as readonly string[]).includes(v);

/** Allowed file types and size for anything we copy from the source. Size is configurable (DOCUMENT_MAX_MB, default 15). */
export const DOCUMENT_MAX_BYTES = Math.max(1, Math.min(100, Number(process.env.DOCUMENT_MAX_MB) || 15)) * 1024 * 1024;
export const DOCUMENT_MIME_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/** Detects the real type from magic bytes — headers from the source are not trusted. */
export function sniffMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "application/pdf";
  return null;
}
