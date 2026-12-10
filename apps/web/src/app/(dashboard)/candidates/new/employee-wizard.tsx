"use client";

import { placeLabel } from "@/lib/marathi-english";
import { useActionState, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, ArrowRight, Check, Download, FileCheck2, Loader2, Plus, X } from "lucide-react";
import { cn } from "cn";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChipsField,
  ChoiceButtons,
  FileField,
  RadioField,
  SelectField,
  TextAreaField,
  TextField,
  UploadBox,
  validateWithin,
  type FieldErrors,
} from "@/components/forms/onboarding-fields";
import {
  BANKS,
  BLOOD_GROUPS,
  CASTES,
  CATEGORIES,
  DEPENDANTS,
  DISABILITY,
  DOCUMENT_UPLOADS,
  EDUCATION_LEVELS,
  EMPLOYEE_TYPES,
  GENDERS,
  LANGUAGES,
  linkProblem,
  LOCAL_BODIES,
  MARITAL,
  percentage,
  PF_CHOICES,
  PREFIXES,
  RELATIONSHIPS,
  RELIGIONS,
  STATES,
  STUDY_MODES,
  YES_NO,
} from "@/lib/validation/onboarding";
import type { OrgTree } from "@/server/services/onboarding.service";
import { DECLARATIONS, requiredDeclarations } from "@/lib/validation/declarations";
import { withBase } from "@/lib/base-path";
import { collectFormBlocks, renderFormPdf } from "@/lib/onboarding-pdf";
import { DeclarationStep } from "./declaration-step";
import { createEmployeeAction, type EmployeeFormState } from "./actions";
import { DraftFieldsContext, useApplicationDraft, type WizardDraft } from "@/components/forms/application-draft";

/** The 8 steps of resourcedata.in's Add new employee form, in the same order. */
const STEPS = [
  { title: "Candidate personal information", short: "Personal" },
  { title: "Candidate bank information", short: "Bank" },
  { title: "Candidate education information", short: "Education" },
  { title: "Candidate documents", short: "Documents" },
  { title: "Candidate additional details", short: "Additional" },
  { title: "Candidate previous employer's information", short: "Employers" },
  { title: "Candidate domicile information", short: "Domicile" },
  { title: "Nominee details", short: "Nominee" },
  { title: "Candidate declaration & consent forms", short: "Declaration" },
  { title: "Onboarding details", short: "Review" },
] as const;

const FIELDS_BY_STEP: string[][] = [
  [
    "prefix", "lastName", "firstName", "fatherOrHusbandName", "nameMarathi", "gender", "email", "officialEmail", "mobile", "whatsapp", "alternateContact",
    "dateOfBirth", "nationality", "panName", "aadhaarName", "permanentAddress", "correspondenceAddress", "sameAsPermanent", "employeeType",
    "departmentHeadId", "departmentId", "subProjectId", "designationId", "districtId", "joiningDate", "uan", "pfNo", "pfDeductionChoice", "esicNo",
    "positionSlug", "officeId",
  ],
  ["bankName", "bankBranch", "accountNumber", "ifsc", "accountHolder", "upi", "file.BANK_PASSBOOK", "file.CANCELLED_CHEQUE"],
  ["edu", "certificates", "file.SSC_CERTIFICATE", "file.HSC_CERTIFICATE", "file.GRADUATION_CERTIFICATE", "file.POSTGRADUATION_CERTIFICATE", "file.OTHER_CERTIFICATE"],
  ["aadhaarNo", "pan", "voterNo", "passportNo", "drivingLicenceNo", "rationCardNo", "residenceProofNo", ...DOCUMENT_UPLOADS.map((d) => `file.${d.kind}`)],
  [
    "bloodGroup", "religion", "category", "caste", "subCaste", "disability", "motherTongue", "languagesKnown", "panFatherName", "fatherName", "fatherDob",
    "fatherOccupation", "motherName", "motherDob", "motherOccupation", "maritalStatus", "dependants", "emergencyContactName", "emergencyRelationship",
    "emergencyContactNo", "socialProfileLink",
  ],
  ["employment", "file.EXPERIENCE_LETTER.1", "file.EXPERIENCE_LETTER.2"],
  [
    "domicileState", "placeOfBirth", "nativeDistrict", "yearsAtPermanentAddress", "schoolingInState", "localBody", "hasCasteCertificate",
    "casteCertificateIssuedBy", "file.CASTE_CERTIFICATE", "criminalCase", "policeJurisdiction",
  ],
  ["nominee", "selfDescription"],
  ["decl"],
  ["file.ONBOARDING_FORM"],
];

/** Which step holds a field (or file) named in a server error, so the wizard can jump straight to it. */
function stepOf(key: string): number {
  for (let i = 0; i < FIELDS_BY_STEP.length; i++) {
    for (const f of FIELDS_BY_STEP[i]!) if (key === f || key.startsWith(`${f}.`)) return i;
  }
  return 0;
}

/** Public job application mode: the post is fixed and the admin-only official fields are not asked. */
export type ApplicationMode = {
  slug: string;
  post: string;
  district: string;
  taluka: string;
  /** Dispensary applied for: id and name. */
  officeId: string;
  office: string;
  unavailable?: boolean;
  /** Signed-in candidate's OTP-verified mobile: filled in and locked (the server uses it regardless). */
  mobile?: string;
  action: (prev: EmployeeFormState, formData: FormData) => Promise<EmployeeFormState>;
};

export type RegistrationPrefill = {
  id: string;
  fullName: string;
  mobile: string;
  departmentHeadId: string;
  departmentId: string | null;
  subProjectId: string | null;
  designationId: string | null;
  prefix?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  fatherName?: string | null;
  aadhaarLast4?: string | null;
  districtId?: string | null;
  taluka?: string | null;
  positionSlug?: string | null;
  officeId?: string | null;
};

const grid = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";
const today = new Date().toISOString().slice(0, 10);
const MOBILE = { inputMode: "numeric" as const, pattern: "[6-9]\\d{9}", maxLength: 10, title: "10-digit mobile number" };

function Section({ title, children, accent }: { title: string; children: React.ReactNode; accent?: boolean }) {
  return (
    <section className="space-y-4 border-t border-dashed pt-6 first:border-t-0 first:pt-0">
      <h3 className={cn("font-semibold", accent ? "border-b pb-2 text-base text-primary" : "text-lg text-brand-navy")}>{title}</h3>
      {children}
    </section>
  );
}

type Address = { line: string; state: string; district: string; taluka: string; pincode: string };

function AddressFields({ prefix, label, errors, mirror }: { prefix: string; label: string; errors: FieldErrors; mirror?: Address }) {
  const disabled = !!mirror;
  // When mirroring, the fields show the permanent address read-only (disabled fields are not submitted).
  const k = mirror ? JSON.stringify(mirror) : "edit";
  return (
    <div className={grid} key={k}>
      <TextAreaField wrapClassName="sm:col-span-2" label={`${label} Address`} name={`${prefix}.line`} required disabled={disabled} errors={errors} maxLength={500} rows={3} defaultValue={mirror?.line} />
      <SelectField label={`${label} State`} name={`${prefix}.state`} options={STATES} required disabled={disabled} errors={errors} defaultValue={mirror?.state ?? "MAHARASHTRA"} />
      <TextField label={`${label} District`} name={`${prefix}.district`} required disabled={disabled} errors={errors} maxLength={100} defaultValue={mirror?.district} />
      <TextField label={`${label} Taluka`} name={`${prefix}.taluka`} required disabled={disabled} errors={errors} maxLength={100} defaultValue={mirror?.taluka} />
      <TextField label="Pin Code" name={`${prefix}.pincode`} required disabled={disabled} errors={errors} inputMode="numeric" pattern="\d{6}" maxLength={6} title="6 digits" defaultValue={mirror?.pincode} />
    </div>
  );
}

function EducationBlock({ level, errors }: { level: (typeof EDUCATION_LEVELS)[number]; errors: FieldErrors }) {
  const n = (f: string) => `edu.${level.key}.${f}`;
  const saved = useContext(DraftFieldsContext)?.fields;
  const [obtained, setObtained] = useState(saved?.[n("marksObtained")] ?? "");
  const [total, setTotal] = useState(saved?.[n("totalMarks")] ?? "");
  const pct = percentage(obtained, total);
  const fixed = level.qualification !== undefined;
  return (
    <Section title={level.title} accent>
      <div className={grid}>
        <TextField label="Qualification" name={n("qualification")} errors={errors} maxLength={150} placeholder="Enter qualification" readOnly={fixed} defaultValue={level.qualification} className={cn(fixed && "bg-muted")} />
        <TextField label="Board / University Name" name={n("board")} errors={errors} maxLength={200} placeholder="Enter board / university name" />
        <TextField label="School / College Name" name={n("school")} errors={errors} maxLength={200} placeholder="Enter school / college name" />
        <TextField label="Location (City)" name={n("location")} errors={errors} maxLength={100} placeholder="Enter location (city)" />
        <TextField label="Year of Passing" name={n("yearOfPassing")} errors={errors} inputMode="numeric" pattern="(19|20)\d{2}" maxLength={4} title="Year, e.g. 2018" placeholder="Enter year of passing" />
        <TextField
          label="Grade"
          name={n("grade")}
          errors={errors}
          maxLength={2}
          pattern="[A-Za-z+\-]{1,2}"
          title="Up to 2 letters or symbols, e.g. A+, B, C+"
          placeholder="e.g. A+"
          autoComplete="off"
          className="uppercase"
          onChange={(e) => {
            // Letters and + / - only, at most two characters.
            const clean = e.target.value.replace(/[^A-Za-z+-]/g, "").slice(0, 2).toUpperCase();
            if (clean !== e.target.value) e.target.value = clean;
          }}
        />
        <TextField label="Marks Obtained" name={n("marksObtained")} errors={errors} inputMode="decimal" pattern="\d{1,6}(\.\d{1,2})?" maxLength={9} placeholder="Enter marks obtained" onChange={(e) => setObtained(e.target.value)} />
        <TextField label="Total Marks" name={n("totalMarks")} errors={errors} inputMode="decimal" pattern="\d{1,6}(\.\d{1,2})?" maxLength={9} placeholder="Enter total marks" onChange={(e) => setTotal(e.target.value)} />
        <TextField label="Percentage (%)" name={`pct.${level.key}`} readOnly tabIndex={-1} value={pct ?? ""} placeholder="Percentage (%)" className="bg-muted" />
        <SelectField label="Study Mode" name={n("studyMode")} options={STUDY_MODES} errors={errors} placeholder="Select mode" defaultValue={fixed ? "Full-Time" : undefined} />
        <FileField wrapClassName="sm:col-span-2" label={level.upload} name={`file.${level.file}`} errors={errors} />
      </div>
    </Section>
  );
}

function EmployerBlock({ i, errors }: { i: number; errors: FieldErrors }) {
  const n = (f: string) => `employment.${i}.${f}`;
  return (
    <div className="rounded-xl border p-5">
      <Section title={`Employer ${i + 1}`} accent>
        <div className={grid}>
          <TextField label="Previous Employer" name={n("employer")} errors={errors} maxLength={200} placeholder="Enter company name" />
          <TextField label="Designation" name={n("designation")} errors={errors} maxLength={150} placeholder="Enter designation" />
          <TextField label="Duration (From Date)" name={n("fromDate")} type="date" errors={errors} max={today} />
          <TextField label="Duration (To Date)" name={n("toDate")} type="date" errors={errors} max={today} />
          <TextField label="Monthly Salary (Rs per Month)" name={n("monthlySalary")} errors={errors} inputMode="numeric" pattern="\d{1,9}" maxLength={9} placeholder="Enter monthly salary" />
          <FileField label="Upload Experience Letter" name={`file.EXPERIENCE_LETTER.${i + 1}`} errors={errors} hint="JPG, JPEG, PNG, PDF (max 2 MB)" />
          <TextField label="Employees' Provident Fund Organisation Number (EPFO No.)" name={n("epfoNo")} errors={errors} maxLength={40} placeholder="Enter EPFO no." />
          <ChoiceButtons label="Has the Previous Employer Processed the EPF Exit?" name={n("exitProcessed")} options={YES_NO} errors={errors} />
          <TextField label="Previous Employer ESIC Code" name={n("esicCode")} errors={errors} maxLength={40} placeholder="Enter ESIC code" />
          <TextAreaField label="Reason for Leaving" name={n("reasonForLeaving")} errors={errors} maxLength={300} placeholder="Enter reason for leaving" />
          <TextAreaField label="Work Description & Key Achievements" name={n("workDescription")} errors={errors} maxLength={1000} placeholder="Enter work description & key achievements" />
          <TextAreaField label="Key Skills Used" name={n("keySkills")} errors={errors} maxLength={500} placeholder="Enter key skills used" />
        </div>
      </Section>
    </div>
  );
}

function OtherCertificates({ errors }: { errors: FieldErrors }) {
  const draft = useContext(DraftFieldsContext);
  const [rows, setRows] = useState<number[]>(() => {
    const keys = [...Object.keys(draft?.fields ?? {}), ...Object.keys(draft?.files ?? {})];
    const slots = keys.flatMap((key) => {
      const match = /^(?:certificates\.|file\.OTHER_CERTIFICATE\.)(\d+)(?:\.|$)/.exec(key);
      return match ? [Number(match[1])] : [];
    });
    return slots.length ? [...new Set(slots)].sort((a, b) => a - b) : [0];
  });
  return (
    <Section title="Other certificates" accent>
      <div className="space-y-3">
        {rows.map((r, idx) => (
          <div key={r} className="relative rounded-lg border bg-muted/20 p-4">
            <p className="mb-3 text-sm font-medium text-primary">Certificate {idx + 1}</p>
            {rows.length > 1 && (
              <button type="button" aria-label={`Remove certificate ${idx + 1}`} onClick={() => {
                draft?.removeFile("file.OTHER_CERTIFICATE." + r);
                setRows(rows.filter((x) => x !== r));
              }} className="absolute right-3 top-3 grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                <X className="size-4" />
              </button>
            )}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_2fr]">
              <TextField label="Name" name={`certificates.${r}.name`} errors={errors} maxLength={150} placeholder="Enter document name" />
              <TextField label="Year" name={`certificates.${r}.year`} errors={errors} inputMode="numeric" pattern="(19|20)\d{2}" maxLength={4} title="Year, e.g. 2018" placeholder="Enter year" />
              <TextField label="Marks" name={`certificates.${r}.marks`} errors={errors} maxLength={40} placeholder="Enter marks" />
              <FileField label="Certificate File" name={`file.OTHER_CERTIFICATE.${r}`} errors={errors} hint="Allowed: JPG, JPEG, PNG, PDF" />
            </div>
          </div>
        ))}
      </div>
      {rows.length < 10 && (
        <Button type="button" variant="outline" onClick={() => setRows([...rows, Array.from({ length: 10 }, (_, i) => i).find((i) => !rows.includes(i))!])}>
          <Plus /> Click to add more certificates
        </Button>
      )}
    </Section>
  );
}

export function EmployeeWizard({ org, registration, application, draft }: { org: OrgTree; registration?: RegistrationPrefill; application?: ApplicationMode; draft?: WizardDraft }) {
  const [state, action, pending] = useActionState(application?.action ?? createEmployeeAction, undefined);
  const [, startTransition] = useTransition();
  const [step, setStep] = useState(0);
  const initial = draft?.fields;
  const [mirror, setMirror] = useState<Address | undefined>(() => initial?.sameAsPermanent === "on" ? {
    line: initial["permanentAddress.line"] ?? "", state: initial["permanentAddress.state"] ?? "",
    district: initial["permanentAddress.district"] ?? "", taluka: initial["permanentAddress.taluka"] ?? "", pincode: initial["permanentAddress.pincode"] ?? "",
  } : undefined);
  const [headId, setHeadId] = useState(registration?.departmentHeadId ?? "");
  const [category, setCategory] = useState(initial?.category ?? "");
  const [casteCert, setCasteCert] = useState(initial?.hasCasteCertificate ?? "");
  const [hasUan, setHasUan] = useState(!!initial?.uan);
  const [criminal, setCriminal] = useState(initial?.criminalCase ?? "");
  const [ticked, setTicked] = useState(() => new Set(Object.keys(initial ?? {}).filter((key) => key.startsWith("decl.") && initial?.[key] === "on").map((key) => key.slice(5))));
  const [pdf, setPdf] = useState<{ blob: Blob; url: string; name: string } | null>(null);
  const [building, setBuilding] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const router = useRouter();
  const declRequired = requiredDeclarations({ hasUan, criminalCase: criminal });
  const declNotApplicable: Record<string, string> = {
    ...(hasUan ? { uan: "Not needed: a UAN was entered on step 1." } : {}),
    ...(criminal === "Yes" ? { criminal: "Not applicable: a criminal case was reported on the domicile step." } : {}),
  };
  const declDone = declRequired.every((k) => ticked.has(k));
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkOk, setLinkOk] = useState(false);

  /** Checks the social / profile link as it is typed (after the first blur) and blocks Next while it is wrong. */
  function checkLink(input: HTMLInputElement, show: boolean) {
    const problem = linkProblem(input.value);
    input.setCustomValidity(problem ?? "");
    setLinkOk(!problem && input.value.trim() !== "");
    if (show || !problem) setLinkError(problem);
  }
  const formRef = useRef<HTMLFormElement>(null);
  const autosave = useApplicationDraft(draft, formRef);
  const errors = useMemo(() => state?.fieldErrors ?? {}, [state]);
  const stepEl = (i: number) => formRef.current?.querySelector<HTMLElement>(`[data-step="${i}"]`) ?? null;

  // A new server error jumps to the first step that has a problem.
  const [seenErrors, setSeenErrors] = useState(errors);
  if (errors !== seenErrors) {
    setSeenErrors(errors);
    const keys = Object.keys(errors);
    if (keys.length) setStep(Math.min(...keys.map(stepOf)));
  }

  const projects = (headId && org.projects[headId]) || org.allProjects;
  const subProjects = headId ? (org.subProjects[headId] ?? []) : [];
  const designations = (headId && org.designations[headId]) || org.allDesignations;
  const opts = (list: { id: string; name: string }[]) => list.map((o) => ({ value: o.id, label: o.name }));
  const fromReg = (v: string | null | undefined) => (registration?.departmentHeadId === headId ? (v ?? "") : "");

  const nameParts = registration?.fullName?.trim().split(/\s+/).filter(Boolean) ?? [];
  const first = registration?.firstName ?? nameParts[0] ?? "";
  const prefillLast = registration?.lastName ?? nameParts.slice(1).join(" ");

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  useEffect(() => () => { if (pdf) URL.revokeObjectURL(pdf.url); }, [pdf]);

  // Saved: download the form that was just confirmed. Admins then open the new profile; applicants see a confirmation.
  useEffect(() => {
    if (!state?.ok || !pdf) return;
    const a = document.createElement("a");
    a.href = pdf.url;
    a.download = pdf.name;
    a.click();
    if (state.candidateId) router.push(`/candidates/${state.candidateId}?added=1`);
  }, [state, pdf, router]);

  /** Step 9 → 10: draws the personal details form (with the ticked declarations) as a PDF for review. */
  async function toReview() {
    const form = formRef.current;
    if (!form || !declDone) return;
    setBuilding(true);
    try {
      const fd = new FormData(form);
      const name = [fd.get("prefix"), fd.get("firstName"), fd.get("lastName")].filter(Boolean).join(" ");
      const blocks = collectFormBlocks(form, STEPS, 8);
      blocks.push({ type: "section", title: "9. Candidate declaration & consent forms" });
      for (const sec of DECLARATIONS) {
        blocks.push({ type: "subheading", title: sec.title });
        if (sec.heading) blocks.push({ type: "paragraph", text: sec.heading, bold: true });
        if (sec.intro) blocks.push({ type: "paragraph", text: sec.intro.en }, { type: "paragraph", text: sec.intro.mr });
        for (const item of sec.items) {
          if (item.statement) blocks.push({ type: "paragraph", text: `${item.statement.en}\n${item.statement.mr}` });
          blocks.push({ type: "check", checked: !declNotApplicable[item.key] && ticked.has(item.key), note: declNotApplicable[item.key], title: item.title, text: item.text });
        }
      }
      const date = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
      blocks.push({ type: "signature", name, date });
      const fileTitle = `Personal Details Form - ${name}`;
      const blob = await renderFormPdf({
        title: "Personal Details Form / वैयक्तिक तपशील फॉर्म",
        subtitle: `${name} · Mobile ${String(fd.get("mobile") ?? "")} · ${date}${application ? ` · ${application.post}, ${placeLabel(application.taluka)}, ${placeLabel(application.office)}` : ""}`,
        blocks,
        fileTitle,
      });
      setPdf({ blob, url: URL.createObjectURL(blob), name: `${fileTitle.replace(/[^\w .-]+/g, "").trim() || "Personal Details Form"}.pdf` });
      setConfirmed(false);
      setStep(9);
    } finally {
      setBuilding(false);
    }
  }

  function permanentNow(): Address {
    const fd = new FormData(formRef.current!);
    const g = (k: string) => String(fd.get(`permanentAddress.${k}`) ?? "");
    return { line: g("line"), state: g("state"), district: g("district"), taluka: g("taluka"), pincode: g("pincode") };
  }

  function go(to: number) {
    if (to > step && !validateWithin(stepEl(step))) return;
    setStep(to);
  }

  function formChanged() {
    autosave.changed();
    if (pdf && step !== 9) {
      setPdf(null);
      setConfirmed(false);
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (application?.unavailable || pending || !pdf || !confirmed) return;
    const form = e.currentTarget;
    // Check every step; open the first one with a problem.
    for (let i = 0; i < STEPS.length; i++) {
      const root = stepEl(i);
      const bad = root?.querySelector<HTMLInputElement>("input:invalid:not(:disabled), select:invalid:not(:disabled), textarea:invalid:not(:disabled)");
      if (bad) {
        setStep(i);
        setTimeout(() => bad.reportValidity(), 50);
        return;
      }
    }
    if (draft && !(await autosave.flush())) return;
    const fd = new FormData(form);
    if (draft) fd.set("draftRevision", String(autosave.revision.current));
    fd.set("file.ONBOARDING_FORM", new File([pdf.blob], pdf.name, { type: "application/pdf" }));
    // Not via the form's action prop: that would reset every field (and chosen file) if the server sends back an error.
    startTransition(() => action(fd));
  }

  if (application && state?.ok) {
    return (
      <Card className="mx-auto max-w-2xl">
        <CardHeader className="items-center text-center">
          <span className="grid size-12 place-items-center rounded-full bg-success/10 text-success"><Check className="size-6" /></span>
          <CardTitle className="text-xl">Application submitted</CardTitle>
          <CardDescription>
            Thank you. Your application for <strong className="text-foreground">{application.post}</strong> was received.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          {state.reference && (
            <p className="text-sm">
              Your reference number is <strong className="font-mono text-base text-brand-navy">{state.reference}</strong>. Please keep it for any enquiry.
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            A copy of your form was downloaded to this device. The recruitment office will review your application and contact you on your mobile number.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {pdf && (
              <Button asChild variant="outline">
                <a href={pdf.url} download={pdf.name}><Download /> Download the form again</a>
              </Button>
            )}
            <Button asChild>
              {draft ? <a href={withBase("/candidate/applications")}>My Applications</a>
                : application.mobile ? <a href={withBase("/candidate")}>Go to my dashboard</a>
                : <Link href="/jobs">Back to all jobs</Link>}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const panel = (i: number) => ({ "data-step": i, hidden: step !== i });
  const last = step === STEPS.length - 1;

  return (
    <DraftFieldsContext.Provider value={draft ? { fields: draft.fields, files: autosave.saved?.files ?? draft.files, removeFile: (name) => {
      autosave.removeFile(name);
      formChanged();
    } } : null}>
    <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-6"
      onChange={(event) => { if (event.target instanceof Element && event.target.matches("input[name], select, textarea[name]")) formChanged(); }}
      onClick={(event) => { if ((event.target as Element).closest("[data-draft-change]")) formChanged(); }}>
      {registration && <input type="hidden" name="registrationId" value={registration.id} />}
      {draft && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 text-sm">
          <p role="status">{autosave.saved?.percent ?? 0}% complete · {autosave.saving ? "Saving…" : autosave.message || (draft.revision ? "Draft saved" : "Changes save automatically")}</p>
          <Button type="button" variant="outline" disabled={pending} onClick={async () => {
            if (await autosave.flush()) router.push("/candidate/applications");
          }}>Save and return to My Applications</Button>
        </div>
      )}

      {/* Stepper */}
      <ol className="flex gap-1 overflow-x-auto pb-1">
        {STEPS.map((s, i) => (
          <li key={s.short} className="min-w-[84px] flex-1">
            <button
              type="button"
              onClick={() => (i < step ? setStep(i) : go(i))}
              className={cn(
                "flex w-full flex-col items-center gap-1 rounded-lg px-1 py-2 text-xs transition-colors",
                i === step ? "bg-primary/10 font-semibold text-primary" : i < step ? "text-foreground hover:bg-accent" : "text-muted-foreground hover:bg-accent",
              )}
            >
              <span className={cn("grid size-7 place-items-center rounded-full border text-[11px] font-semibold", i < step ? "border-primary bg-primary text-primary-foreground" : i === step ? "border-primary" : "")}>
                {i < step ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span className="truncate">{s.short}</span>
            </button>
          </li>
        ))}
      </ol>

      {state?.error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="text-xl">{STEPS[step]!.title}</CardTitle>
            <CardDescription>
              Fields marked <span className="text-destructive">*</span> are required.
            </CardDescription>
          </div>
          <span className="shrink-0 rounded-md border border-brand-orange/40 bg-brand-orange/10 px-3 py-1 text-sm font-medium text-brand-navy">
            Step {step + 1} of {STEPS.length}
          </span>
        </CardHeader>
        <CardContent>
          {/* 1 · Personal, address, official */}
          <div {...panel(0)} className="space-y-6">
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <SelectField label="Prefix" name="prefix" options={PREFIXES} required errors={errors} placeholder="- Select -" defaultValue={registration?.prefix ?? undefined} />
                <TextField label="Last Name" name="lastName" required errors={errors} defaultValue={prefillLast} maxLength={60} />
                <TextField label="First Name" name="firstName" required errors={errors} defaultValue={first} maxLength={60} />
                <TextField label="Father's / Husband's Name" name="fatherOrHusbandName" required errors={errors} defaultValue={registration?.fatherName ?? undefined} maxLength={150} />
              </div>
              <div className={grid}>
                <TextField label="Candidate Name (Marathi)" name="nameMarathi" required errors={errors} placeholder="उदा. राहुल पाटील" lang="mr" maxLength={150} />
              </div>
              <RadioField label="Select Gender" name="gender" options={GENDERS} required errors={errors} />
              <div className={grid}>
                <TextField label="Email ID" name="email" type="email" required errors={errors} maxLength={120} />
                {!application && <TextField label="Email ID (Official)" name="officialEmail" type="email" errors={errors} maxLength={120} />}
                <TextField label="Mobile No." name="mobile" required errors={errors} defaultValue={registration?.mobile ?? application?.mobile} readOnly={!!draft || !!application?.mobile} {...MOBILE} />
                <TextField label="WhatsApp Number" name="whatsapp" required errors={errors} {...MOBILE} />
                <TextField label="Alternate Contact Number" name="alternateContact" required errors={errors} {...MOBILE} />
                <TextField label="Date of Birth" name="dateOfBirth" type="date" required errors={errors} max={today} />
                <SelectField label="Nationality" name="nationality" options={["Indian"]} required errors={errors} defaultValue="Indian" />
                <TextField label="Name as on PAN Card" name="panName" required errors={errors} maxLength={150} />
                <TextField label="Name as on Aadhaar Card" name="aadhaarName" required errors={errors} maxLength={150} />
              </div>
            </div>

            <Section title="Address">
              <div onInput={() => mirror && setMirror(permanentNow())}>
                <AddressFields prefix="permanentAddress" label="Permanent" errors={errors} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="sameAsPermanent" checked={!!mirror} onChange={(e) => setMirror(e.target.checked ? permanentNow() : undefined)} className="size-4 accent-primary" />
                Same as Permanent Address
              </label>
              <AddressFields prefix="correspondenceAddress" label="Correspondence" errors={errors} mirror={mirror} />
            </Section>

            <Section title={application ? "Post applied for" : "Official information"}>
              <div className={grid}>
                {application && (
                  <>
                    <input type="hidden" name="positionSlug" value={application.slug} />
                    {/* Honeypot: hidden from people, filled by bots. */}
                    <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
                    <TextField wrapClassName="sm:col-span-2" label="Post" name="postLabel" readOnly tabIndex={-1} value={application.post} className="bg-muted" />
                    <TextField label="District" name="postDistrict" readOnly tabIndex={-1} value={application.district} className="bg-muted" />
                    <input type="hidden" name="officeId" value={application.officeId} />
                    <TextField label="Taluka" name="postTaluka" readOnly tabIndex={-1} value={placeLabel(application.taluka)} className="bg-muted" />
                    <TextField wrapClassName="sm:col-span-2" label="Dispensary" name="postOffice" readOnly tabIndex={-1} value={placeLabel(application.office)} className="bg-muted" errors={errors} />
                  </>
                )}
                {!application && (
                  <>
                <SelectField label="Type of Employee" name="employeeType" options={EMPLOYEE_TYPES} required errors={errors} />
                <SelectField label="Department" name="departmentHeadId" options={opts(org.heads)} required errors={errors} value={headId} onChange={(e) => setHeadId(e.target.value)} />
                <SelectField key={`p-${headId}`} label="Project" name="departmentId" options={opts(projects)} required errors={errors} defaultValue={fromReg(registration?.departmentId)} disabled={!headId} />
                <SelectField
                  key={`s-${headId}`}
                  label="Sub-Project"
                  name="subProjectId"
                  options={opts(subProjects)}
                  required={subProjects.length > 0}
                  errors={errors}
                  defaultValue={fromReg(registration?.subProjectId)}
                  disabled={!headId || subProjects.length === 0}
                  placeholder={headId && subProjects.length === 0 ? "No sub-projects for this department" : "-- Select --"}
                />
                <SelectField key={`d-${headId}`} label="Designation" name="designationId" options={opts(designations)} required errors={errors} defaultValue={fromReg(registration?.designationId)} disabled={!headId} />
                <SelectField label="Posting District" name="districtId" options={opts(org.districts)} required errors={errors} defaultValue={org.districts.length === 1 ? org.districts[0]!.id : undefined} />
                <TextField label="Joining Date" name="joiningDate" type="date" errors={errors} />
                  </>
                )}
                <TextField label="Universal Account Number (UAN No.)" name="uan" errors={errors} inputMode="numeric" pattern="\d{12}" maxLength={12} title="12 digits" onChange={(e) => setHasUan(e.target.value.trim() !== "")} />
                <TextField label="Provident Fund Number (PF No.)" name="pfNo" errors={errors} maxLength={40} />
                <SelectField label="PF % Deduction Choice" name="pfDeductionChoice" options={PF_CHOICES} errors={errors} />
                <TextField wrapClassName="sm:col-span-2" label="Candidate's State Insurance Corporation Number (ESIC No.)" name="esicNo" errors={errors} inputMode="numeric" pattern="\d{10,17}" maxLength={17} title="10–17 digits" />
              </div>
            </Section>
          </div>

          {/* 2 · Bank */}
          <div {...panel(1)} className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Bank Name" name="bankName" options={BANKS} required errors={errors} placeholder="-Select-" />
              <TextField label="Bank Branch Name" name="bankBranch" required errors={errors} maxLength={150} placeholder="Enter bank branch name" />
              <TextField label="Bank Account Number" name="accountNumber" required errors={errors} inputMode="numeric" pattern="\d{6,20}" maxLength={20} title="6–20 digits" placeholder="Enter bank account number" />
              <TextField label="Bank IFSC Code" name="ifsc" required errors={errors} pattern="[A-Za-z]{4}0[A-Za-z0-9]{6}" maxLength={11} className="uppercase" title="e.g. SBIN0001234" placeholder="Enter bank IFSC code" />
              <TextField label="Your Name at Bank" name="accountHolder" required errors={errors} maxLength={150} placeholder="Enter your name at bank" />
              <TextField label="UPI ID (Optional)" name="upi" errors={errors} maxLength={130} placeholder="Enter UPI ID" />
              <FileField label="Upload Front Page of Bank Passbook" name="file.BANK_PASSBOOK" required errors={errors} />
              <FileField label="Cancelled Cheque" name="file.CANCELLED_CHEQUE" errors={errors} hint="Allowed file types: JPG, JPEG, PNG, PDF" />
            </div>
            <p className="text-xs text-muted-foreground">Bank details and both files are stored encrypted.</p>
          </div>

          {/* 3 · Education */}
          <div {...panel(2)} className="space-y-6">
            {EDUCATION_LEVELS.map((l) => (
              <EducationBlock key={l.key} level={l} errors={errors} />
            ))}
            <OtherCertificates errors={errors} />
          </div>

          {/* 4 · Documents */}
          <div {...panel(3)} className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <TextField
                label="Aadhaar Card No."
                name="aadhaarNo"
                required={!autosave.saved?.aadhaar}
                data-saved-aadhaar={autosave.saved?.aadhaar}
                errors={errors}
                inputMode="numeric"
                pattern="\d{12}"
                maxLength={12}
                title="12 digits"
                autoComplete="off"
                hint={autosave.saved?.aadhaar ? "Saved Aadhaar ending in " + autosave.saved.aadhaar + ". Enter the full number to replace it." : "Only the last 4 digits are kept."}
              />
              <TextField label="PAN Card No." name="pan" required errors={errors} pattern="[A-Za-z]{5}\d{4}[A-Za-z]" maxLength={10} className="uppercase" title="e.g. ABCDE1234F" placeholder="PAN card no." />
              <TextField label="Voter Card No." name="voterNo" errors={errors} maxLength={30} className="uppercase" placeholder="Voter card no." />
              <TextField label="Passport No." name="passportNo" errors={errors} maxLength={12} className="uppercase" placeholder="Passport no." />
              <TextField label="Driving License No." name="drivingLicenceNo" errors={errors} maxLength={30} className="uppercase" placeholder="Driving license no." />
              <TextField label="Ration Card No." name="rationCardNo" errors={errors} maxLength={30} className="uppercase" placeholder="Ration card no." />
              <TextField label="Residence Proof No." name="residenceProofNo" errors={errors} maxLength={40} className="uppercase" placeholder="Residence proof no." />
            </div>
            <div className={grid}>
              {DOCUMENT_UPLOADS.map((d) => (
                <UploadBox key={d.kind} label={d.label} name={`file.${d.kind}`} required={"required" in d && d.required} errors={errors} />
              ))}
            </div>
            <p className="text-xs text-muted-foreground">JPG, JPEG, PNG or PDF, up to 2 MB each. Identity documents are stored encrypted.</p>
          </div>

          {/* 5 · Additional details */}
          <div {...panel(4)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Blood Group" name="bloodGroup" options={BLOOD_GROUPS} errors={errors} placeholder="-Select-" />
              <SelectField label="Religion" name="religion" options={RELIGIONS} errors={errors} placeholder="Select" />
              <SelectField label="Category" name="category" options={CATEGORIES} errors={errors} placeholder="Select" onChange={(e) => setCategory(e.target.value)} />
              <SelectField key={`caste-${category ? "on" : "off"}`} label="Caste" name="caste" options={CASTES} errors={errors} placeholder="Select" disabled={!category} hint={category ? undefined : "Choose a category first"} />
              <TextField label="Sub-Caste" name="subCaste" errors={errors} maxLength={80} placeholder="Enter sub caste" />
              <SelectField label="Physical Disability" name="disability" options={DISABILITY} errors={errors} placeholder="-Select-" />
              <SelectField label="Mother Tongue" name="motherTongue" options={LANGUAGES} errors={errors} placeholder="-Select-" />
              <ChipsField label="Languages Known" name="languagesKnown" options={LANGUAGES} errors={errors} />
              <TextField label="Father Name as on PAN Card" name="panFatherName" errors={errors} maxLength={150} placeholder="Enter father's name" />
              <TextField label="Father Full Name" name="fatherName" errors={errors} maxLength={150} placeholder="Enter father full name" />
              <TextField label="Father's DOB" name="fatherDob" type="date" errors={errors} max={today} />
              <TextField label="Father's Occupation" name="fatherOccupation" errors={errors} maxLength={100} placeholder="Enter occupation" />
              <TextField label="Mother's Name" name="motherName" errors={errors} maxLength={150} placeholder="Enter mother's name" />
              <TextField label="Mother's DOB" name="motherDob" type="date" errors={errors} max={today} />
              <TextField label="Mother's Occupation" name="motherOccupation" errors={errors} maxLength={100} placeholder="Enter occupation" />
              <SelectField label="Marital Status" name="maritalStatus" options={MARITAL} errors={errors} placeholder="-Select-" />
              <SelectField label="No. of Dependant Person" name="dependants" options={DEPENDANTS} errors={errors} placeholder="-Select-" />
              <TextField label="Emergency Contact Name" name="emergencyContactName" errors={errors} maxLength={150} placeholder="Enter emergency contact name" />
              <SelectField label="Relationship" name="emergencyRelationship" options={RELATIONSHIPS} errors={errors} placeholder="- Select relationship -" />
              <TextField label="Emergency Contact Number" name="emergencyContactNo" errors={errors} {...MOBILE} placeholder="Enter phone" />
              <TextField
                label="Social Media / Public Profile Link"
                name="socialProfileLink"
                type="url"
                errors={linkError ? { socialProfileLink: linkError } : errors}
                maxLength={300}
                placeholder="Enter social media or public profile link"
                hint={linkOk ? "✓ Valid link" : "e.g. https://linkedin.com/in/your-name"}
                onBlur={(e) => checkLink(e.currentTarget, true)}
                onChange={(e) => checkLink(e.currentTarget, !!linkError)}
              />
            </div>
          </div>

          {/* 6 · Previous employers */}
          <div {...panel(5)} className="space-y-5">
            <p className="text-sm text-muted-foreground">Leave blank for a fresher.</p>
            <EmployerBlock i={0} errors={errors} />
            <EmployerBlock i={1} errors={errors} />
          </div>

          {/* 7 · Domicile */}
          <div {...panel(6)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="State" name="domicileState" options={STATES} required errors={errors} defaultValue="MAHARASHTRA" />
              <TextField label="Place of Birth (Village / Taluka / District)" name="placeOfBirth" required errors={errors} maxLength={150} />
              <TextField label="Native District" name="nativeDistrict" required errors={errors} maxLength={100} />
              <TextField label="Duration at Permanent Address (In Years)" name="yearsAtPermanentAddress" required errors={errors} inputMode="numeric" pattern="\d{1,2}" maxLength={2} title="Number of years" />
              <SelectField label="School / Education History in State" name="schoolingInState" options={YES_NO} required errors={errors} />
              <SelectField label="Select Local Body Registration" name="localBody" options={LOCAL_BODIES} required errors={errors} />
              <SelectField label="Do You Have a Caste Certificate?" name="hasCasteCertificate" options={YES_NO} required errors={errors} onChange={(e) => setCasteCert(e.target.value)} />
              <TextField
                label="Caste Certificate Issued By"
                name="casteCertificateIssuedBy"
                required={casteCert === "Yes"}
                disabled={casteCert !== "Yes"}
                errors={errors}
                maxLength={150}
                placeholder={casteCert === "Yes" ? "e.g. Sub-Divisional Officer, Jalgaon" : "Only if you have a caste certificate"}
              />
              {casteCert === "Yes" ? (
                <FileField label="Upload Caste Certificate" name="file.CASTE_CERTIFICATE" errors={errors} hint="Allowed formats: JPG, JPEG, PNG, PDF (max size: 2 MB)" />
              ) : (
                <div className="hidden sm:block" />
              )}
              <SelectField label="Any Criminal Case?" name="criminalCase" options={YES_NO} required errors={errors} onChange={(e) => setCriminal(e.target.value)} />
              <TextField label="Police Jurisdiction Area" name="policeJurisdiction" required errors={errors} maxLength={200} placeholder="e.g. Jalgaon City Police Station" />
            </div>
          </div>

          {/* 8 · Nominee */}
          <div {...panel(7)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Nominee's Last Name First Name Middle Name" name="nominee.name" required errors={errors} maxLength={150} placeholder="Enter name" />
              <SelectField label="Nominee's Gender" name="nominee.gender" options={GENDERS} required errors={errors} placeholder="-Select-" />
              <TextField label="Nominee's DOB" name="nominee.dateOfBirth" type="date" required errors={errors} max={today} />
              <TextField label="Nominee's Mobile Number" name="nominee.mobile" required errors={errors} {...MOBILE} placeholder="Enter mobile number" />
              <SelectField label="Nominee's Relationship" name="nominee.relationship" options={RELATIONSHIPS} required errors={errors} placeholder="Select" />
              <TextAreaField label="Self Description" name="selfDescription" errors={errors} maxLength={1000} placeholder="Self description" />
            </div>
            <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
              {application
                ? "Your application goes only to the recruitment office. Your answers and every document you attach are stored encrypted, and only the last 4 digits of your Aadhaar number are kept."
                : "The employee is saved in Resource Data only. Nothing is sent to MahaHRD / resourcedata.in. Personal, identity, bank, PF, family and caste details and identity documents are stored encrypted, and the record gets an employee code starting with APP-."}
            </p>
          </div>

          {/* 9 · Declaration & consent */}
          <div {...panel(8)}>
            <DeclarationStep
              ticked={ticked}
              required={declRequired}
              errors={errors}
              notApplicable={declNotApplicable}
              onToggle={(k, on) =>
                setTicked((prev) => {
                  const next = new Set(prev);
                  if (on) next.add(k);
                  else next.delete(k);
                  return next;
                })
              }
            />
          </div>

          {/* 10 · Onboarding details: review the generated form, confirm, submit and download */}
          <div {...panel(9)} className="space-y-5">
            {pdf ? (
              <iframe src={pdf.url} title="Personal Details Form" className="h-[75vh] min-h-[480px] w-full rounded-lg border bg-muted" />
            ) : (
              <p className="text-sm text-muted-foreground">Go back to the declaration step and press Submit declaration to prepare the form.</p>
            )}
            <label className="mx-auto flex max-w-3xl cursor-pointer items-start gap-3 text-sm">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-primary" />
              I confirm that all information provided is correct and final. I do not wish to make any changes before submission.
            </label>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {last ? (
          <>
            <Button type="button" variant="secondary" onClick={() => setStep(0)} disabled={pending}>
              <ArrowLeft /> Edit details
            </Button>
            <Button type="submit" disabled={pending || autosave.saving || application?.unavailable || !confirmed || !pdf}>
              {pending ? <Loader2 className="animate-spin" /> : <Download />}
              {pending ? (application ? "Submitting…" : "Saving…") : application ? "Submit application and download form" : "Submit and download form"}
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="secondary" onClick={() => setStep(step - 1)} disabled={step === 0 || pending || building}>
              <ArrowLeft /> Back
            </Button>
            {step === 8 ? (
              <Button type="button" onClick={toReview} disabled={!declDone || building} className="bg-success text-white hover:bg-success/90">
                {building ? <Loader2 className="animate-spin" /> : <FileCheck2 />}
                {building ? "Preparing the form…" : "Submit declaration"}
              </Button>
            ) : (
              <Button type="button" onClick={() => go(step + 1)}>
                Next <ArrowRight />
              </Button>
            )}
          </>
        )}
      </div>
    </form>
    </DraftFieldsContext.Provider>
  );
}
