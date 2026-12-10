import { describe, expect, it } from "vitest";
import { allSubmittedAnswers } from "@/lib/hr-application-answers";

const answers = {
  positionSlug: "multipurpose-worker-hingoli", officeId: "o2414",
  firstName: "Asha", lastName: "Patil", sameAsPermanent: true, languagesKnown: ["Marathi", "Hindi"],
  permanentAddress: { line: "12 Main Road", district: "Hingoli" },
  employment: [{ employer: "Clinic" }],
  bankName: "SBI", accountNumber: "1234567890", ifsc: "SBIN0001234",
  aadhaarNo: "1234", pan: "ABCDE1234F",
};

describe("allSubmittedAnswers", () => {
  it("lists every answer the candidate entered, without the form's routing fields", () => {
    const facts = Object.fromEntries(allSubmittedAnswers(answers, { bank: true, identity: true }));
    expect(facts).toMatchObject({
      "First Name": "Asha", "Same As Permanent": "Yes", "Languages Known": "Marathi, Hindi",
      "Permanent Address / Line": "12 Main Road", "Employment / 1 / Employer": "Clinic",
      "Account Number": "1234567890", IFSC: "SBIN0001234", PAN: "ABCDE1234F", "Aadhaar Number (Last 4 Digits)": "1234",
    });
    expect(Object.values(facts)).not.toContain("o2414");
  });

  it("hides bank and identity answers without those permissions", () => {
    const labels = allSubmittedAnswers(answers, { bank: false, identity: false }).map(([label]) => label);
    expect(labels).toContain("First Name");
    for (const hidden of ["Bank Name", "Account Number", "IFSC", "PAN", "Aadhaar Number (Last 4 Digits)"]) expect(labels).not.toContain(hidden);
  });
});
