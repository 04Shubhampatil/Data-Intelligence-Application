import { describe, expect, it } from "vitest";
import { CASTES, employeeSchema, formToObject, linkProblem, percentage } from "@/lib/validation/onboarding";
import { DECLARATION_KEYS, requiredDeclarations } from "@/lib/validation/declarations";
import { applicationProgress } from "@/lib/validation/application-progress";

/** A complete, valid Add employee submission (all 8 steps' required fields). */
function valid(): Record<string, unknown> {
  return {
    prefix: "Mr.", lastName: "Suryawanshi", firstName: "Nitin", fatherOrHusbandName: "Keshavrao", nameMarathi: "नितीन", gender: "Male",
    email: "nitin@example.com", mobile: "7410009535", whatsapp: "7410009535", alternateContact: "7410009537", dateOfBirth: "1998-08-15",
    nationality: "Indian", panName: "NITIN K SURYAWANSHI", aadhaarName: "NITIN K SURYAWANSHI",
    permanentAddress: { line: "House 12, Shivaji Nagar", state: "MAHARASHTRA", district: "Jalgaon", taluka: "Jalgaon", pincode: "425001" },
    sameAsPermanent: "on",
    employeeType: "Payroll", departmentHeadId: "head1", departmentId: "dept1", designationId: "desig1", districtId: "dist1",
    bankName: "State Bank of India", bankBranch: "Jalgaon Main", accountNumber: "12345678901", ifsc: "sbin0001234", accountHolder: "Nitin Suryawanshi",
    aadhaarNo: "4356 7686 4356", pan: "abcde1234f",
    domicileState: "MAHARASHTRA", placeOfBirth: "Jalgaon", nativeDistrict: "Jalgaon", yearsAtPermanentAddress: "15", schoolingInState: "Yes",
    localBody: "Gram Panchayat", hasCasteCertificate: "No", criminalCase: "No", policeJurisdiction: "Jalgaon City Police Station",
    nominee: { name: "Keshavrao Suryawanshi", gender: "Male", dateOfBirth: "1970-05-12", mobile: "7410009538", relationship: "Father" },
    decl: Object.fromEntries(DECLARATION_KEYS.map((k) => [k, "on"])),
  };
}

it("counts valid required fields and documents toward application progress", () => {
  const fixed = { mobile: "7410009535", officeId: "o0002", positionSlug: "multipurpose-worker-pune" };
  const fields = { email: "candidate@example.com", mobile: fixed.mobile, sameAsPermanent: "on" };
  const base = applicationProgress(fields, [], undefined, fixed);
  expect(applicationProgress({ ...fields, "edu.ssc.school": "Optional school", voterNo: "ABCD1234" }, [], undefined, fixed)).toEqual(base);
  expect(applicationProgress({ ...fields, email: "invalid" }, [], undefined, fixed).percent).toBeLessThan(base.percent);
  expect(applicationProgress(fields, ["file.BANK_PASSBOOK"], undefined, fixed).percent).toBeGreaterThan(base.percent);
  expect(applicationProgress(fields, ["file.CANCELLED_CHEQUE"], undefined, fixed)).toEqual(base);
});

describe("declarations (step 9)", () => {
  it("records which declarations were accepted", () => {
    const r = employeeSchema.parse(valid());
    expect(r.declarations.accepted).toEqual(DECLARATION_KEYS);
    expect(r.declarations.uanConsent).toBe("Yes");
  });

  it("refuses the form when a required declaration is not ticked", () => {
    const v = valid();
    v.decl = { ...(v.decl as object), medical: undefined };
    const r = employeeSchema.safeParse(v);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.path.join("."))).toContain("decl.medical");
  });

  it("does not ask for the UAN creation consent when a UAN was entered", () => {
    const v = valid();
    v.uan = "100123456789";
    v.decl = Object.fromEntries(DECLARATION_KEYS.filter((k) => k !== "uan").map((k) => [k, "on"]));
    const r = employeeSchema.parse(v);
    expect(r.declarations.accepted).not.toContain("uan");
    expect(r.declarations.uanConsent).toBeUndefined();
  });

  it("does not accept the no-criminal-case declaration when a criminal case was reported", () => {
    expect(employeeSchema.safeParse({ ...valid(), criminalCase: "Yes" }).success).toBe(false);
    const v = { ...valid(), criminalCase: "Yes", decl: Object.fromEntries(DECLARATION_KEYS.filter((k) => k !== "criminal").map((k) => [k, "on"])) };
    expect(employeeSchema.safeParse(v).success).toBe(true);
  });

  it("lists the required declarations per candidate", () => {
    expect(requiredDeclarations({ hasUan: false })).toEqual(DECLARATION_KEYS);
    expect(requiredDeclarations({ hasUan: true, criminalCase: "Yes" })).not.toEqual(expect.arrayContaining(["uan", "criminal"]));
  });
});

describe("employeeSchema (Add employee, 8 steps)", () => {
  it("accepts a complete submission and keeps only the last 4 Aadhaar digits", () => {
    const r = employeeSchema.safeParse(valid());
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.aadhaarNo).toBe("4356");
    expect(JSON.stringify(r.data)).not.toContain("435676864356");
    expect(r.data.pan).toBe("ABCDE1234F");
    expect(r.data.ifsc).toBe("SBIN0001234");
    expect(r.data.correspondenceAddress).toBeUndefined();
  });

  it("requires the bank, document, domicile and nominee fields from the source form", () => {
    for (const key of ["bankName", "accountNumber", "ifsc", "aadhaarNo", "pan", "placeOfBirth", "policeJurisdiction", "nominee"]) {
      const v = valid();
      delete v[key];
      const r = employeeSchema.safeParse(v);
      expect(r.success, key).toBe(false);
    }
  });

  it("rejects a partial Aadhaar number", () => {
    const r = employeeSchema.safeParse({ ...valid(), aadhaarNo: "4356" });
    expect(r.success).toBe(false);
  });

  it("asks who issued the caste certificate only when there is one", () => {
    const r = employeeSchema.safeParse({ ...valid(), hasCasteCertificate: "Yes" });
    expect(r.success).toBe(false);
    if (r.success) return;
    expect(r.error.issues.map((i) => i.path.join("."))).toContain("casteCertificateIssuedBy");
    expect(employeeSchema.safeParse({ ...valid(), hasCasteCertificate: "Yes", casteCertificateIssuedBy: "SDO Jalgaon" }).success).toBe(true);
  });

  it("drops empty employer and certificate blocks and parses languages", () => {
    const r = employeeSchema.parse({
      ...valid(),
      employment: [{ employer: "Sai Technologies", fromDate: "2022-06-01", toDate: "2023-05-31", monthlySalary: "18000", exitProcessed: "Yes" }, { employer: "" }],
      certificates: [{ name: "" }, { name: "MS-CIT", year: "2019" }],
      languagesKnown: "English,Hindi,Marathi",
    });
    expect(r.employment).toHaveLength(1);
    expect(r.certificates).toEqual([{ name: "MS-CIT", year: "2019" }]);
    expect(r.languagesKnown).toEqual(["English", "Hindi", "Marathi"]);
  });

  it("accepts grades of up to 2 letters or symbols on the education step", () => {
    const grade = (g: string) => employeeSchema.safeParse({ ...valid(), edu: { ssc: { grade: g } } });
    for (const g of ["A+", "B", "c+", "O", "B-"]) expect(grade(g).success, g).toBe(true);
    for (const g of ["A++", "9", "A1", "AB+", "1st"]) expect(grade(g).success, g).toBe(false);
    const ok = grade("c+");
    expect(ok.success && ok.data.edu.ssc?.grade).toBe("C+");
  });

  it("rejects an employer whose to date is before the from date", () => {
    const r = employeeSchema.safeParse({ ...valid(), employment: [{ employer: "X", fromDate: "2023-01-01", toDate: "2022-01-01" }] });
    expect(r.success).toBe(false);
  });
});

describe("linkProblem (social / public profile link)", () => {
  it("accepts real http(s) links", () => {
    for (const l of ["https://example.com/nitin-suryawanshi", "https://www.linkedin.com/in/nitin", "http://github.com/nitin", "https://x.com/a?b=1"]) {
      expect(linkProblem(l), l).toBeNull();
    }
  });
  it("explains what is wrong with a bad link", () => {
    expect(linkProblem("linkedin.com/in/nitin")).toMatch(/https:\/\//);
    expect(linkProblem("https://linkedin")).toMatch(/website name/);
    expect(linkProblem("https://my site.com")).toMatch(/spaces/);
    expect(linkProblem("javascript:alert(1)")).toMatch(/https:\/\//);
    expect(linkProblem("https://user:pass@example.com")).toMatch(/password/);
    expect(linkProblem("https://-bad-.com")).toMatch(/website name/);
  });
  it("is enforced on the server too", () => {
    expect(employeeSchema.safeParse({ ...valid(), socialProfileLink: "https://linkedin" }).success).toBe(false);
    expect(employeeSchema.safeParse({ ...valid(), socialProfileLink: "https://linkedin.com/in/x" }).success).toBe(true);
  });
});

describe("caste", () => {
  it("only accepts a caste from the dropdown list", () => {
    expect(CASTES).toContain("Koli (Tokare Koli, Malhar Koli)");
    expect(employeeSchema.safeParse({ ...valid(), category: "OBC (Other Backward Classes)", caste: "Kunbi" }).success).toBe(true);
    expect(employeeSchema.safeParse({ ...valid(), caste: "Something else" }).success).toBe(false);
  });
});

describe("percentage", () => {
  it("computes 2-decimal percentages and ignores impossible marks", () => {
    expect(percentage("450", "500")).toBe("90.00");
    expect(percentage("333", "500")).toBe("66.60");
    expect(percentage("600", "500")).toBeUndefined();
    expect(percentage("", "500")).toBeUndefined();
  });
});

describe("formToObject", () => {
  it("nests dotted names and skips files", () => {
    const fd = new FormData();
    fd.set("edu.ssc.board", "Pune");
    fd.set("employment.1.employer", "Acme");
    fd.set("file.PAN", new File(["x"], "pan.png"));
    const o = formToObject(fd);
    expect(o).toEqual({ edu: { ssc: { board: "Pune" } }, employment: [{ employer: "Acme" }] });
  });
});
