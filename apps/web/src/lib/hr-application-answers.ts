const reviewFields = new Set([
  "prefix", "firstName", "lastName", "nameMarathi", "email", "mobile", "whatsapp", "alternateContact",
  "dateOfBirth", "nationality", "sameAsPermanent", "languagesKnown", "socialProfileLink", "domicileState",
  "placeOfBirth", "nativeDistrict", "yearsAtPermanentAddress", "schoolingInState", "localBody", "selfDescription",
]);

export function isHrReviewField(key: string) {
  return reviewFields.has(key) ||
    /^(permanentAddress|correspondenceAddress)\.(line|state|district|taluka|pincode)$/.test(key) ||
    /^edu\.(ssc|hsc|grad|pg)\.(qualification|board|school|location|yearOfPassing|grade|marksObtained|totalMarks|studyMode)$/.test(key) ||
    /^employment\.[01]\.(employer|designation|fromDate|toDate|reasonForLeaving|workDescription|keySkills)$/.test(key) ||
    /^certificates\.\d+\.(name|year|marks)$/.test(key);
}

export function reviewFieldLabel(key: string) {
  return key.split(".").map((part) => /^\d+$/.test(part) ? String(Number(part) + 1) :
    part.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase())).join(" / ");
}

export function hrSubmittedAnswers(data: Record<string, unknown>) {
  const facts: [string, string][] = [];
  function visit(entries: Record<string, unknown>, prefix = "") {
    for (const [key, value] of Object.entries(entries)) {
      const field = prefix + key;
      if (isHrReviewField(field)) {
        const text = typeof value === "boolean" ? (value ? "Yes" : "No") :
          typeof value === "string" ? value.trim() :
          Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string").join(", ") : "";
        if (text) facts.push([reviewFieldLabel(field), text]);
      } else if (value && typeof value === "object" && /^(?:(?:permanentAddress|correspondenceAddress)|edu(?:\.(ssc|hsc|grad|pg))?|(?:employment|certificates)(?:\.\d+)?)$/.test(field)) {
        visit(value as Record<string, unknown>, field + ".");
      }
    }
  }
  visit(data);
  return facts;
}

const BANK_FIELDS = new Set(["bankName", "bankBranch", "accountNumber", "ifsc", "accountHolder", "upi"]);
const IDENTITY_FIELDS = new Set(["aadhaarName", "aadhaarNo", "pan"]);
/** Routing values of the form, not something the candidate typed. */
const INTERNAL_FIELDS = new Set(["positionSlug", "officeId", "website", "decl"]);
const LABELS: Record<string, string> = { ifsc: "IFSC", pan: "PAN", upi: "UPI ID", aadhaarNo: "Aadhaar Number (Last 4 Digits)", aadhaarName: "Name as on Aadhaar" };
const labelOf = (field: string) => LABELS[field] ?? reviewFieldLabel(field);

/**
 * Every answer the candidate gave, for a full reviewer (Super Admin) to check against the documents.
 * Bank and identity answers need the same permissions as those details on an employee's record.
 */
export function allSubmittedAnswers(data: Record<string, unknown>, can: { bank: boolean; identity: boolean }) {
  const facts: [string, string][] = [];
  function visit(value: unknown, field: string) {
    if (value === null || value === undefined) return;
    if (Array.isArray(value) && value.every((entry) => typeof entry === "string")) {
      const text = value.map((entry) => entry.trim()).filter(Boolean).join(", ");
      if (text) facts.push([labelOf(field), text]);
    } else if (typeof value === "object") {
      for (const [key, child] of Object.entries(value as Record<string, unknown>)) visit(child, field ? `${field}.${key}` : key);
    } else {
      const text = typeof value === "boolean" ? (value ? "Yes" : "No") : String(value).trim();
      if (text) facts.push([labelOf(field), text]);
    }
  }
  for (const [key, value] of Object.entries(data)) {
    if (INTERNAL_FIELDS.has(key)) continue;
    if (BANK_FIELDS.has(key) && !can.bank) continue;
    if (IDENTITY_FIELDS.has(key) && !can.identity) continue;
    visit(value, key);
  }
  return facts;
}
