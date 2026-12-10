import { address, applicantFields, formToObject, linkedApplicationSchema } from "./onboarding";
import { requiredDeclarations } from "./declarations";

const addressFields = address("Permanent").shape;
const sections = {
  "Personal information": [
    "prefix", "firstName", "lastName", "fatherOrHusbandName", "nameMarathi", "gender", "email", "mobile",
    "whatsapp", "alternateContact", "dateOfBirth", "nationality", "panName", "aadhaarName",
    ...Object.keys(addressFields).map((key) => "permanentAddress." + key),
  ],
  "Bank information": ["bankName", "bankBranch", "accountNumber", "ifsc", "accountHolder", "file.BANK_PASSBOOK"],
  "Identity documents": ["aadhaarNo", "pan", "file.AADHAAR_FRONT", "file.AADHAAR_BACK", "file.PAN"],
  Domicile: ["domicileState", "placeOfBirth", "nativeDistrict", "yearsAtPermanentAddress", "schoolingInState", "localBody", "hasCasteCertificate", "criminalCase", "policeJurisdiction"],
  Nominee: Object.keys(applicantFields.nominee.shape).map((key) => "nominee." + key),
  "Declarations and consent": [],
};
export const REQUIRED_SECTIONS = Object.keys(sections);
export const NO_PROGRESS = { percent: 0, completed: [] as string[], pending: REQUIRED_SECTIONS };

export function draftFields(fd: FormData) {
  const fields: Record<string, string> = {};
  for (const [name, value] of fd) {
    if (typeof value !== "string" || value.length > 1000 || name === "aadhaarNo") continue;
    if (Object.hasOwn(applicantFields, name)
      || /^(permanentAddress|correspondenceAddress|nominee|decl)\.[a-zA-Z][a-zA-Z0-9_-]{0,40}$/.test(name)
      || /^edu\.(ssc|hsc|grad|pg)\.[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(name)
      || /^(certificates\.(?:[0-9]|1[0-9]|20)|employment\.[01])\.[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(name)) {
      fields[name] = value;
    }
  }
  return fields;
}

export function applicationProgress(
  fields: Record<string, string>,
  files: readonly string[],
  aadhaar: string | undefined,
  fixed: { mobile: string; officeId: string; positionSlug: string },
) {
  const fd = new FormData();
  for (const [name, value] of Object.entries(fields)) fd.set(name, value);
  const parsed = formToObject(fd);
  const correspondence = fields.sameAsPermanent === "on" ? [] : Object.keys(addressFields).map((key) => "correspondenceAddress." + key);
  const checklists = {
    ...sections,
    "Personal information": [...sections["Personal information"], ...correspondence],
    Domicile: [...sections.Domicile, ...(fields.hasCasteCertificate === "Yes" ? ["casteCertificateIssuedBy"] : [])],
    "Declarations and consent": requiredDeclarations({
      hasUan: !!fields.uan?.trim(),
      criminalCase: fields.criminalCase,
    }).map((key) => "decl." + key),
  };
  function valid(key: string) {
    const [root, leaf] = key.split(".");
    if (root === "file") return files.includes(key);
    if (root === "decl") return fields[key] === "on";
    if (root === "aadhaarNo") return !!aadhaar;
    if (root === "casteCertificateIssuedBy" && !fields[key]?.trim()) return false;
    if (root === "mobile") return fields[key] === fixed.mobile;
    if (root === "permanentAddress" || root === "correspondenceAddress") {
      return addressFields[leaf as keyof typeof addressFields].safeParse(fields[key]).success;
    }
    if (root === "nominee") {
      const schema = applicantFields.nominee.shape;
      return schema[leaf as keyof typeof schema].safeParse(fields[key]).success;
    }
    return !!fields[key]?.trim() && applicantFields[root as keyof typeof applicantFields].safeParse(fields[key]).success;
  }

  let total = 0;
  let done = 0;
  const completed: string[] = [];
  const pending: string[] = [];
  for (const [section, keys] of Object.entries(checklists)) {
    const passed = keys.filter(valid).length;
    total += keys.length;
    done += passed;
    (passed === keys.length ? completed : pending).push(section);
  }
  if (done === total && !linkedApplicationSchema(aadhaar).safeParse({ ...parsed, ...fixed, aadhaarNo: aadhaar }).success) {
    pending.push("Form validation");
  }
  return { percent: pending.length ? Math.min(99, Math.round(done * 100 / total)) : 100, completed, pending };
}

export function draftStatus(percent: number, lastActivityAt: Date | null) {
  if (!lastActivityAt) return "Incomplete · Not started";
  return percent === 100 ? "Ready to submit" : "In progress";
}
