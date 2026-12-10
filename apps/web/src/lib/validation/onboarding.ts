import { z } from "zod";
import { DECLARATION_KEYS, requiredDeclarations } from "./declarations";
import { JOB_SLUGS } from "@/lib/jobs";

/** Empty inputs become undefined so optional fields stay optional. */
const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : typeof v === "string" ? v.trim() : v);
const req = (label: string, max = 150) => z.preprocess(blank, z.string({ error: `Enter ${label}` }).min(1, `Enter ${label}`).max(max));
const opt = (max = 150) => z.preprocess(blank, z.string().max(max).optional());
const mobile = (label: string) => z.preprocess(blank, z.string({ error: `Enter ${label}` }).regex(/^[6-9]\d{9}$/, `${label} must be a 10-digit Indian mobile number`));
const optMobile = (label: string) => z.preprocess(blank, z.string().regex(/^[6-9]\d{9}$/, `${label} must be a 10-digit mobile number`).optional());
const id = z.preprocess(blank, z.string().regex(/^[a-z0-9]{1,40}$/i).optional());
const reqId = (label: string) => z.preprocess(blank, z.string({ error: `Choose ${label}` }).regex(/^[a-z0-9]{1,40}$/i, `Choose ${label}`));
const isoDate = (label: string) => z.preprocess(blank, z.string({ error: `Enter ${label}` }).regex(/^\d{4}-\d{2}-\d{2}$/, `Enter ${label}`));
const optDate = z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date").optional());
const upper = (v: unknown) => (typeof v === "string" ? blank(v.toUpperCase()) : v);

export const STATES = [
  "ANDHRA PRADESH", "ARUNACHAL PRADESH", "ASSAM", "BIHAR", "CHHATTISGARH", "GOA", "GUJARAT", "HARYANA", "HIMACHAL PRADESH", "JHARKHAND",
  "KARNATAKA", "KERALA", "MADHYA PRADESH", "MAHARASHTRA", "MANIPUR", "MEGHALAYA", "MIZORAM", "NAGALAND", "ODISHA", "PUNJAB", "RAJASTHAN",
  "SIKKIM", "TAMIL NADU", "TELANGANA", "TRIPURA", "UTTAR PRADESH", "UTTARAKHAND", "WEST BENGAL",
] as const;
export const PREFIXES = ["Mr.", "Mrs.", "Ms."] as const;
export const GENDERS = ["Male", "Female", "Other"] as const;
export const EMPLOYEE_TYPES = ["Payroll", "Contractual - RHE"] as const;
export const PF_CHOICES = ["Standard", "Higher"] as const;
export const MARITAL = ["Single", "Married", "Widowed", "Divorced"] as const;
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export const YES_NO = ["Yes", "No"] as const;
export const STUDY_MODES = ["Full-Time", "Part-Time", "Distance"] as const;
export const RELIGIONS = ["Hindu", "Muslim", "Christian", "Sikh", "Buddhist", "Jain", "Parsi", "Jewish", "Other"] as const;
export const CATEGORIES = [
  "Open / General", "OBC (Other Backward Classes)", "SC (Scheduled Caste)", "ST (Scheduled Tribe)", "VJ / DT (NT-A)", "NT-B", "NT-C", "NT-D",
  "SBC (Special Backward Class)", "SEBC", "EWS (Economically Weaker Section)",
] as const;
/** Caste choices, in the order of resourcedata.in's Caste dropdown (step 5). */
export const CASTES = [
  "Kunbi", "Kunbi Maratha", "Kunbi Patil", "Kunbi Tirale", "Vanjari", "Teli", "Lingayat", "Mali", "Full Mali", "Gurav", "Sutar", "Lohar", "Sonar",
  "Kumbhar", "Nhavi (Nabhik)", "Dhangar", "Bhavsar", "Shimpi (Namdev Shimpi)", "Koshti (Devang Koshti / Halba Koshti)", "Panchal", "Wani / Vaishya Wani",
  "Jangam", "Lingayat Wani / Lingayat Teli", "Lonari", "Dhobi", "Parit", "Hatkar", "Koli (Tokare Koli, Malhar Koli)", "Gawali / Gavli", "Bari",
  "Pawar / Powar", "Chaukalshi Mali", "Padmashali", "Bhavsar Shimpi", "Gosavi / Nathpanthi Gosavi", "Tamboli", "Other",
] as const;

/**
 * A public web link: http(s) only, a real host name with a dot and a letter TLD (example.com), no spaces.
 * Shared by the browser check and the server check so both say the same thing.
 */
export function linkProblem(v: string): string | null {
  const s = v.trim();
  if (!s) return null;
  if (/\s/.test(s)) return "The link can't contain spaces";
  if (!/^https?:\/\//i.test(s)) return "The link must start with https:// or http://";
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return "This is not a valid link";
  }
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname) || u.hostname.split(".").some((p) => !p || p.startsWith("-") || p.endsWith("-"))) {
    return "The link needs a real website name, e.g. https://linkedin.com/in/your-name";
  }
  if (u.username || u.password) return "The link can't contain a user name or password";
  if (s.length > 300) return "The link is too long (300 characters at most)";
  return null;
}

export const DISABILITY = ["No", "Yes"] as const;
export const LANGUAGES = ["Marathi", "Hindi", "English", "Urdu", "Gujarati", "Kannada", "Telugu", "Tamil", "Bengali", "Punjabi", "Konkani", "Sindhi", "Other"] as const;
export const DEPENDANTS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"] as const;
export const RELATIONSHIPS = [
  "Father", "Mother", "Husband", "Wife", "Son", "Daughter", "Brother", "Sister", "Grandfather", "Grandmother", "Uncle", "Aunt", "Friend", "Other",
] as const;
export const LOCAL_BODIES = ["Gram Panchayat", "Nagar Panchayat", "Municipal Council", "Municipal Corporation", "Cantonment Board"] as const;
export const BANKS = [
  "State Bank of India", "Bank of Maharashtra", "Bank of Baroda", "Bank of India", "Canara Bank", "Central Bank of India", "Indian Bank",
  "Indian Overseas Bank", "Punjab National Bank", "Punjab & Sind Bank", "UCO Bank", "Union Bank of India", "HDFC Bank", "ICICI Bank", "Axis Bank",
  "Kotak Mahindra Bank", "IDBI Bank", "IDFC First Bank", "IndusInd Bank", "Yes Bank", "Federal Bank", "RBL Bank", "Bandhan Bank",
  "AU Small Finance Bank", "India Post Payments Bank", "Maharashtra Gramin Bank", "Vidarbha Konkan Gramin Bank",
  "District Central Co-operative Bank", "Maharashtra State Co-operative Bank", "Other",
] as const;

/** Education blocks on step 3, in the source's order. SSC and HSC have a fixed qualification. */
export const EDUCATION_LEVELS = [
  { key: "ssc", title: "10th / SSC", qualification: "SSC", file: "SSC_CERTIFICATE", upload: "Upload SSC Certificate" },
  { key: "hsc", title: "12th / HSC", qualification: "HSC", file: "HSC_CERTIFICATE", upload: "Upload HSC Certificate" },
  { key: "grad", title: "Graduate education", qualification: undefined, file: "GRADUATION_CERTIFICATE", upload: "Upload Graduation Certificate" },
  { key: "pg", title: "Post graduate education", qualification: undefined, file: "POSTGRADUATION_CERTIFICATE", upload: "Upload Post Graduate Certificate" },
] as const;

/** Upload boxes on step 4 ("Candidate documents"), in the source's order. */
export const DOCUMENT_UPLOADS = [
  { kind: "PROFILE_PHOTO", label: "Profile Picture" },
  { kind: "AADHAAR_FRONT", label: "Aadhaar Card Front", required: true },
  { kind: "AADHAAR_BACK", label: "Aadhaar Card Back", required: true },
  { kind: "PAN", label: "PAN Card", required: true },
  { kind: "VOTER_ID", label: "Voter Card" },
  { kind: "DRIVING_LICENCE", label: "Driving License" },
  { kind: "PASSPORT", label: "Passport" },
  { kind: "RATION_CARD", label: "Ration Card" },
  { kind: "RESIDENCE_PROOF", label: "Residence Proof" },
  { kind: "MEDICAL_CERTIFICATE", label: "Medical Certificate" },
  { kind: "POLICE_VERIFICATION", label: "Police Verification" },
  { kind: "TYPING_CERTIFICATE", label: "Typing Certificate" },
  { kind: "RESUME", label: "Resume" },
  { kind: "APPOINTMENT_LETTER", label: "Last Employer Appointment / Offer Letter" },
  { kind: "EXPERIENCE_LETTER", label: "Last Employer Experience Letter" },
  { kind: "RELIEVING_LETTER", label: "Last Employer Relieving Letter" },
] as const;

/** Uploads the server insists on (the browser checks them too). */
/** The generated onboarding form PDF may be larger than an uploaded scan (several rendered pages). */
export const FORM_PDF_MAX_BYTES = 10 * 1024 * 1024;
export const REQUIRED_UPLOADS = ["AADHAAR_FRONT", "AADHAAR_BACK", "PAN", "BANK_PASSBOOK"] as const;
export const UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
export const UPLOAD_ACCEPT = "image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf";

const address = (label: string) =>
  z.object({
    line: req(`${label} address`, 500),
    state: z.enum(STATES, { error: `Choose the ${label.toLowerCase()} state` }),
    district: req(`${label.toLowerCase()} district`, 100),
    taluka: req(`${label.toLowerCase()} taluka`, 100),
    pincode: z.preprocess(blank, z.string({ error: `Enter the ${label.toLowerCase()} pin code` }).regex(/^\d{6}$/, "Pin code must be 6 digits")),
  });

const num = (label: string) => z.preprocess(blank, z.string().regex(/^\d{1,6}(\.\d{1,2})?$/, `${label} must be a number`).optional());
const year = z.preprocess(blank, z.string().regex(/^(19|20)\d{2}$/, "Year looks like 2018").optional());
const educationBlock = z.object({
  qualification: opt(150),
  board: opt(200),
  school: opt(200),
  location: opt(100),
  yearOfPassing: year,
  grade: z.preprocess(upper, z.string().regex(/^[A-Z+-]{1,2}$/, "Grade is up to 2 letters or symbols, e.g. A+, B, C+").optional()),
  marksObtained: num("Marks obtained"),
  totalMarks: num("Total marks"),
  studyMode: z.preprocess(blank, z.enum(STUDY_MODES).optional()),
});
const certificateRow = z.object({ name: opt(150), year, marks: opt(40) });
const employerBlock = z.object({
  employer: opt(200),
  designation: opt(150),
  fromDate: optDate,
  toDate: optDate,
  monthlySalary: z.preprocess(blank, z.string().regex(/^\d{1,9}$/, "Monthly salary must be a whole number of rupees").optional()),
  epfoNo: opt(40),
  exitProcessed: z.preprocess(blank, z.enum(YES_NO).optional()),
  esicCode: opt(40),
  reasonForLeaving: opt(300),
  workDescription: opt(1000),
  keySkills: opt(500),
});
const hasAny = (o: Record<string, unknown>) => Object.values(o).some((v) => v !== undefined);
const optIdNo = (label: string, max = 30) => z.preprocess(upper, z.string().regex(/^[A-Z0-9/ -]+$/, `${label} looks wrong`).min(4, `${label} looks too short`).max(max).optional());

/** Every field of the form. The admin form uses all of them; the public job application leaves the official ones out. */
const employeeFields = {
    registrationId: id,
    // ── Step 1 · Personal information
    prefix: z.enum(PREFIXES, { error: "Choose a prefix" }),
    lastName: req("the last name", 60),
    firstName: req("the first name", 60),
    fatherOrHusbandName: req("the father's / husband's name"),
    nameMarathi: req("the name in Marathi"),
    gender: z.enum(GENDERS, { error: "Choose a gender" }),
    email: z.preprocess(blank, z.email({ error: "Enter a valid email" }).max(120)),
    officialEmail: z.preprocess(blank, z.email({ error: "Enter a valid official email" }).max(120).optional()),
    mobile: mobile("Mobile no."),
    whatsapp: mobile("WhatsApp number"),
    alternateContact: mobile("Alternate contact number"),
    dateOfBirth: isoDate("the date of birth"),
    nationality: z.preprocess(blank, z.literal("Indian").default("Indian")),
    panName: req("the name as on PAN card"),
    aadhaarName: req("the name as on Aadhaar card"),
    //    Address
    permanentAddress: address("Permanent"),
    sameAsPermanent: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
    correspondenceAddress: z.unknown().optional(),
    //    Official information
    employeeType: z.enum(EMPLOYEE_TYPES, { error: "Choose the type of employee" }),
    departmentHeadId: reqId("a department"),
    departmentId: reqId("a project"),
    subProjectId: id, // required when the department has sub-projects (checked on the server)
    designationId: reqId("a designation"),
    districtId: reqId("the posting district"),
    joiningDate: optDate,
    uan: z.preprocess(blank, z.string().regex(/^\d{12}$/, "UAN must be 12 digits").optional()),
    pfNo: opt(40),
    pfDeductionChoice: z.preprocess(blank, z.enum(PF_CHOICES).optional()),
    esicNo: z.preprocess(blank, z.string().regex(/^\d{10,17}$/, "ESIC number must be 10–17 digits").optional()),
    // ── Step 2 · Bank
    bankName: z.preprocess(blank, z.enum(BANKS, { error: "Choose the bank" })),
    bankBranch: req("the bank branch name"),
    accountNumber: z.preprocess(blank, z.string({ error: "Enter the bank account number" }).regex(/^\d{6,20}$/, "Account number must be 6–20 digits")),
    ifsc: z.preprocess(upper, z.string({ error: "Enter the IFSC code" }).regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "IFSC looks like SBIN0001234")),
    accountHolder: req("your name at the bank"),
    upi: z.preprocess(blank, z.string().regex(/^[\w.-]{2,64}@[A-Za-z]{2,64}$/, "UPI ID looks like name@bank").optional()),
    // ── Step 3 · Education
    edu: z.object({ ssc: educationBlock, hsc: educationBlock, grad: educationBlock, pg: educationBlock }).partial().default({}),
    certificates: z.array(certificateRow).max(10).default([]),
    // ── Step 4 · Documents. Only the last 4 Aadhaar digits are ever kept: the full number is dropped right here.
    aadhaarNo: z.preprocess(
      (v) => (typeof v === "string" ? blank(v.replace(/\s+/g, "")) : v),
      z.string({ error: "Enter the Aadhaar card number" }).regex(/^\d{12}$/, "Aadhaar number must be 12 digits").transform((v) => v.slice(-4)),
    ),
    pan: z.preprocess(upper, z.string({ error: "Enter the PAN card number" }).regex(/^[A-Z]{5}\d{4}[A-Z]$/, "PAN looks like ABCDE1234F")),
    voterNo: optIdNo("Voter card number"),
    passportNo: optIdNo("Passport number", 12),
    drivingLicenceNo: optIdNo("Driving license number"),
    rationCardNo: optIdNo("Ration card number"),
    residenceProofNo: optIdNo("Residence proof number", 40),
    // ── Step 5 · Additional details
    bloodGroup: z.preprocess(blank, z.enum(BLOOD_GROUPS).optional()),
    religion: z.preprocess(blank, z.enum(RELIGIONS).optional()),
    category: z.preprocess(blank, z.enum(CATEGORIES).optional()),
    caste: z.preprocess(blank, z.enum(CASTES, { error: "Choose a caste from the list" }).optional()),
    subCaste: opt(80),
    disability: z.preprocess(blank, z.enum(DISABILITY).optional()),
    motherTongue: z.preprocess(blank, z.enum(LANGUAGES).optional()),
    languagesKnown: z.preprocess((v) => (typeof v === "string" ? (v ? v.split(",") : []) : v), z.array(z.enum(LANGUAGES)).max(LANGUAGES.length).default([])),
    panFatherName: opt(150),
    fatherName: opt(),
    fatherDob: optDate,
    fatherOccupation: opt(100),
    motherName: opt(),
    motherDob: optDate,
    motherOccupation: opt(100),
    maritalStatus: z.preprocess(blank, z.enum(MARITAL).optional()),
    dependants: z.preprocess(blank, z.enum(DEPENDANTS).optional()),
    emergencyContactName: opt(),
    emergencyRelationship: z.preprocess(blank, z.enum(RELATIONSHIPS).optional()),
    emergencyContactNo: optMobile("Emergency contact number"),
    socialProfileLink: z.preprocess(
      blank,
      z
        .string()
        .optional()
        .superRefine((v, ctx) => {
          const problem = v ? linkProblem(v) : null;
          if (problem) ctx.addIssue({ code: "custom", message: problem });
        }),
    ),
    // ── Step 6 · Previous employers
    employment: z.array(employerBlock).max(2).default([]),
    // ── Step 7 · Domicile (mother's maiden name is deliberately not collected — data policy)
    domicileState: z.enum(STATES, { error: "Choose the state" }),
    placeOfBirth: req("the place of birth"),
    nativeDistrict: req("the native district", 100),
    yearsAtPermanentAddress: z.preprocess(blank, z.string({ error: "Enter the years at the permanent address" }).regex(/^\d{1,2}$/, "Enter the number of years")),
    schoolingInState: z.enum(YES_NO, { error: "Choose yes or no" }),
    localBody: z.enum(LOCAL_BODIES, { error: "Choose the local body registration" }),
    hasCasteCertificate: z.enum(YES_NO, { error: "Choose yes or no" }),
    casteCertificateIssuedBy: opt(150),
    criminalCase: z.enum(YES_NO, { error: "Choose yes or no" }),
    policeJurisdiction: req("the police jurisdiction area", 200),
    // ── Step 8 · Nominee
    nominee: z.object({
      name: req("the nominee's name"),
      gender: z.enum(GENDERS, { error: "Choose the nominee's gender" }),
      dateOfBirth: isoDate("the nominee's date of birth"),
      mobile: mobile("Nominee's mobile number"),
      relationship: z.enum(RELATIONSHIPS, { error: "Choose the nominee's relationship" }),
    }),
    selfDescription: opt(1000),
    // ── Step 9 · Declaration & consent (checkboxes named decl.<key>)
    decl: z.record(z.string(), z.unknown()).default({}),
};

// The named fields are dropped on purpose; the rest is what an applicant fills in.
const {
  registrationId: _registrationId, officialEmail: _officialEmail, employeeType: _employeeType, departmentHeadId: _departmentHeadId,
  departmentId: _departmentId, subProjectId: _subProjectId, designationId: _designationId, districtId: _districtId, joiningDate: _joiningDate,
  ...applicantFields
} = employeeFields;
type ApplicantBase = z.output<z.ZodObject<typeof applicantFields>>;

/** Cross-field rules shared by both forms: caste certificate, employer dates, declarations, correspondence address. */
function finish<T extends ApplicantBase>(v: T, ctx: z.RefinementCtx) {
    if (v.hasCasteCertificate === "Yes" && !v.casteCertificateIssuedBy) {
      ctx.addIssue({ code: "custom", path: ["casteCertificateIssuedBy"], message: "Enter who issued the caste certificate" });
    }
    for (const [i, e] of v.employment.entries()) {
      if (e.fromDate && e.toDate && e.toDate < e.fromDate) ctx.addIssue({ code: "custom", path: ["employment", i, "toDate"], message: "The to date is before the from date" });
    }
    const ticked = DECLARATION_KEYS.filter((k) => v.decl[k] === "on");
    for (const k of requiredDeclarations({ hasUan: !!v.uan, criminalCase: v.criminalCase })) {
      if (!ticked.includes(k)) ctx.addIssue({ code: "custom", path: ["decl", k], message: "Tick every declaration to continue" });
    }
    if (v.criminalCase === "Yes" && ticked.includes("criminal")) {
      ctx.addIssue({ code: "custom", path: ["decl", "criminal"], message: "This declaration contradicts the criminal case reported on the domicile step" });
    }
    const declarations = { accepted: ticked.filter((k) => !(k === "uan" && v.uan)), uanConsent: v.uan ? undefined : ticked.includes("uan") ? "Yes" : "No" };
    const certificates = v.certificates.filter(hasAny);
    const employment = v.employment.filter(hasAny);
    if (v.sameAsPermanent) return { ...v, declarations, certificates, employment, correspondenceAddress: undefined };
    const parsed = address("Correspondence").safeParse(v.correspondenceAddress ?? {});
    if (!parsed.success) {
      for (const i of parsed.error.issues) ctx.addIssue({ ...i, path: ["correspondenceAddress", ...i.path] } as never);
      return z.NEVER;
    }
    return { ...v, declarations, certificates, employment, correspondenceAddress: parsed.data };
}

export const employeeSchema = z.object(employeeFields).transform(finish);
export type EmployeeInput = z.output<typeof employeeSchema>;

/**
 * Public job application (/jobs/<post>/apply): the same form without the admin-only official fields
 * (type of employee, department, project, designation, posting district, joining date, official email).
 */
const applicationFields = {
    ...applicantFields,
    positionSlug: z.string().refine((s) => JOB_SLUGS.includes(s), "Choose a post from the jobs page"),
    officeId: z.string({ error: "Choose a position on the jobs page" }).regex(/^o\d{4}$/, "Choose a position on the jobs page"),
    website: z.string().max(0).optional(), // honeypot: real people never fill it
};
export const applicationSchema = z.object(applicationFields).transform(finish);
export type ApplicationInput = z.output<typeof applicationSchema>;

/** Only the server can supply the last four digits of an Aadhaar validated in a saved draft. */
export function linkedApplicationSchema(savedAadhaar: string | undefined) {
  return savedAadhaar
    ? z.object({ ...applicationFields, aadhaarNo: z.union([applicantFields.aadhaarNo, z.literal(savedAadhaar)]) }).transform(finish)
    : applicationSchema;
}

export { applicantFields, address };

/** Percentage from marks obtained / total marks, as the source shows it (2 decimals). */
export function percentage(obtained?: string, total?: string): string | undefined {
  const o = Number(obtained);
  const t = Number(total);
  if (!obtained || !total || !Number.isFinite(o) || !Number.isFinite(t) || t <= 0 || o > t) return undefined;
  return ((o / t) * 100).toFixed(2);
}

/** Public registration (/register): the short first step only. */
export const registrationSchema = z.object({
  departmentHeadId: reqId("a department"),
  departmentId: reqId("a project"),
  subProjectId: id,
  designationId: reqId("a designation"),
  mobile: mobile("Mobile number"),
  fullName: z.preprocess(blank, z.string({ error: "Enter your name" }).min(3, "Enter your full name").max(150).regex(/^[\p{L} .'-]+$/u, "Use letters only")),
  website: z.string().max(0).optional(), // honeypot: real people never fill it
});

/**
 * FormData → nested object. Names like `permanentAddress.state` and `employment.0.employer` become
 * `{ permanentAddress: { state } }` and `{ employment: [{ employer }] }`. Files are skipped (handled separately).
 */
export function formToObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) {
    if (typeof value !== "string" || key.startsWith("$")) continue; // skip files and React's action fields
    const parts = key.split(".");
    if (parts.some((part) => !part || ["__proto__", "prototype", "constructor"].includes(part) || (/^\d+$/.test(part) && Number(part) > 20))) continue;
    let node: Record<string, unknown> | unknown[] = out;
    parts.forEach((part, i) => {
      const last = i === parts.length - 1;
      const k: string | number = /^\d+$/.test(part) ? Number(part) : part;
      const container = node as Record<string | number, unknown>;
      if (last) container[k] = value;
      else if (!Object.hasOwn(container, k) || typeof container[k] !== "object" || container[k] === null) {
        node = (container[k] = /^\d+$/.test(parts[i + 1]!) ? [] : {}) as Record<string, unknown> | unknown[];
      } else node = container[k] as Record<string, unknown> | unknown[];
    });
  }
  for (const k of ["certificates", "employment"]) if (Array.isArray(out[k])) out[k] = (out[k] as unknown[]).filter(Boolean);
  return out;
}
