import "server-only";
import { randomBytes } from "node:crypto";
import {
  documentAad,
  documentKey,
  DOCUMENT_DEFS,
  DOCUMENT_MIME_EXT,
  encryptBytes,
  encryptSecret,
  isDocumentKind,
  LocalFileStorage,
  scanBytes,
  sha256Hex,
  sniffMime,
  type DocumentKind,
  groupHash,
  isEmptyGroup,
  isEmptyPersonal,
  personalAad,
  personalDetailsSchema,
  personalHash,
  SENSITIVE_GROUPS,
  sensitiveAad,
  type SensitiveGroup,
} from "@di/core";
import { prisma, type Prisma } from "@di/db";
import type { CurrentUser } from "@/server/auth/session";
import { EDUCATION_LEVELS, FORM_PDF_MAX_BYTES, percentage, REQUIRED_UPLOADS, UPLOAD_MAX_BYTES, type EmployeeInput } from "@/lib/validation/onboarding";

/** The pseudo source that owns employees added in the app. Inactive and adapter "manual", so the sync worker never touches it. */
const MANUAL_ADAPTER = "manual";

async function manualSourceId(): Promise<string> {
  const found = await prisma.sourceConnection.findFirst({ where: { adapterKey: MANUAL_ADAPTER }, select: { id: true } });
  if (found) return found.id;
  const created = await prisma.sourceConnection.create({
    data: { name: "Added in app", adapterKey: MANUAL_ADAPTER, baseUrl: "app://local", isActive: false },
    select: { id: true },
  });
  return created.id;
}

export type OrgOption = { id: string; name: string };
/** Department → project / sub-project / designation choices, derived from the records we already hold. */
export type OrgTree = {
  heads: OrgOption[];
  projects: Record<string, OrgOption[]>;
  subProjects: Record<string, OrgOption[]>;
  designations: Record<string, OrgOption[]>;
  allProjects: OrgOption[];
  allDesignations: OrgOption[];
  districts: OrgOption[];
};

export async function getOrgTree(user: Pick<CurrentUser, "districtScopeIds">): Promise<OrgTree> {
  const [heads, departments, subProjects, designations, districts, combos] = await Promise.all([
    prisma.departmentHead.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.department.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.subProject.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, departmentHeadId: true } }),
    prisma.designation.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.district.findMany({
      where: user.districtScopeIds.length ? { id: { in: user.districtScopeIds } } : {},
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.candidate.groupBy({ by: ["departmentHeadId", "departmentId", "designationId"], where: { departmentHeadId: { not: null } } }),
  ]);
  const deptById = new Map(departments.map((d) => [d.id, d]));
  const desigById = new Map(designations.map((d) => [d.id, d]));
  const projects: Record<string, OrgOption[]> = {};
  const desigs: Record<string, OrgOption[]> = {};
  const push = (map: Record<string, OrgOption[]>, key: string, o: OrgOption | undefined) => {
    if (!o) return;
    const list = (map[key] ??= []);
    if (!list.some((x) => x.id === o.id)) list.push(o);
  };
  for (const c of combos) {
    if (!c.departmentHeadId) continue;
    if (c.departmentId) push(projects, c.departmentHeadId, deptById.get(c.departmentId));
    if (c.designationId) push(desigs, c.departmentHeadId, desigById.get(c.designationId));
  }
  for (const list of [...Object.values(projects), ...Object.values(desigs)]) list.sort((a, b) => a.name.localeCompare(b.name));
  const subs: Record<string, OrgOption[]> = {};
  for (const s of subProjects) (subs[s.departmentHeadId] ??= []).push({ id: s.id, name: s.name });
  return { heads, projects, subProjects: subs, designations: desigs, allProjects: departments, allDesignations: designations, districts };
}

/** Checks that the chosen department / project / sub-project / designation / district exist and fit together. */
export async function checkOrgChoice(input: {
  departmentHeadId: string;
  departmentId?: string | null;
  subProjectId?: string | null;
  designationId?: string | null;
  districtId?: string | null;
}): Promise<string | null> {
  const [head, dept, sub, desig, district] = await Promise.all([
    prisma.departmentHead.findUnique({ where: { id: input.departmentHeadId }, select: { id: true } }),
    input.departmentId ? prisma.department.findUnique({ where: { id: input.departmentId }, select: { id: true } }) : null,
    input.subProjectId ? prisma.subProject.findUnique({ where: { id: input.subProjectId }, select: { departmentHeadId: true } }) : null,
    input.designationId ? prisma.designation.findUnique({ where: { id: input.designationId }, select: { id: true } }) : null,
    input.districtId ? prisma.district.findUnique({ where: { id: input.districtId }, select: { id: true } }) : null,
  ]);
  if (!head) return "Choose a department from the list.";
  if (input.departmentId && !dept) return "Choose a project from the list.";
  if (input.subProjectId && sub?.departmentHeadId !== input.departmentHeadId) return "The sub-project doesn't belong to the chosen department.";
  if (!input.subProjectId && (await prisma.subProject.count({ where: { departmentHeadId: input.departmentHeadId } }))) return "Choose a sub-project.";
  if (input.designationId && !desig) return "Choose a designation from the list.";
  if (input.districtId && !district) return "Choose a district from the list.";
  return null;
}

/** An existing record with this mobile number (synced or added here), if any. */
export async function findByMobile(mobile: string) {
  return prisma.candidateProfile.findFirst({
    where: { mobile, candidate: { isDeletedAtSource: false } },
    select: { candidate: { select: { id: true, fullName: true } } },
  });
}

/** App-generated employee code, e.g. APP-K3F9Q2XW. Never collides with MahaHRD profile ids (digits / "E…"). */
const newCode = () => `APP-${randomBytes(5).toString("hex").toUpperCase()}`;

/**
 * Creates an employee from the Add employee form. Same storage rules as the sync:
 * profile & employment details and every sensitive group are AES-256-GCM encrypted and bound to the
 * candidate id; only the last 4 Aadhaar digits are kept; no portal username/password is ever stored.
 */
export async function createEmployee(input: EmployeeInput, actor: CurrentUser, opts: { registrationId?: string } = {}) {
  const sourceConnectionId = await manualSourceId();
  const now = new Date();
  const fullName = [input.firstName, input.lastName].join(" ").replace(/\s+/g, " ").trim();
  const correspondence = input.sameAsPermanent ? input.permanentAddress : input.correspondenceAddress;

  const personal = personalDetailsSchema.parse({
    prefix: input.prefix,
    nameMarathi: input.nameMarathi,
    nationality: input.nationality,
    permanentAddress: input.permanentAddress,
    correspondenceAddress: correspondence,
    fatherOrHusbandName: input.fatherOrHusbandName,
    dateOfBirth: input.dateOfBirth,
    address: correspondence ? [correspondence.line, correspondence.taluka, correspondence.district, correspondence.state].filter(Boolean).join(", ") : undefined,
    pincode: correspondence?.pincode,
    alternateContact: input.alternateContact,
    bloodGroup: input.bloodGroup,
    maritalStatus: input.maritalStatus,
    emergencyContactName: input.emergencyContactName,
    emergencyContactNo: input.emergencyContactNo,
    emergencyContactRelationship: input.emergencyRelationship,
    languagesKnown: input.languagesKnown.length ? input.languagesKnown : undefined,
    socialProfileLink: input.socialProfileLink,
    selfDescription: input.selfDescription,
    declarations: { ...input.declarations, acceptedAt: now.toISOString() },
    education: [
      ...EDUCATION_LEVELS.flatMap((l) => {
        const e = input.edu[l.key];
        // SSC/HSC arrive with a fixed qualification and a default study mode; anything else means it was filled in.
        const { qualification, studyMode: _mode, ...entered } = e ?? {};
        if (!e || !Object.values({ ...entered, qualification: l.qualification ? undefined : qualification }).some((v) => v !== undefined)) return [];
        const pct = percentage(e.marksObtained, e.totalMarks);
        return [{
          level: l.title,
          qualification: l.qualification ?? e.qualification,
          board: e.board,
          school: e.school,
          location: e.location,
          yearOfPassing: e.yearOfPassing,
          grade: e.grade,
          marksObtained: e.marksObtained,
          totalMarks: e.totalMarks,
          percentage: pct,
          marks: pct ? `${pct}%` : e.grade,
          studyMode: e.studyMode,
        }];
      }),
      ...input.certificates.map((c) => ({ level: "Other certificate", qualification: c.name, yearOfPassing: c.year, marks: c.marks })),
    ],
    employment: input.employment.map((e) => ({
      employer: e.employer,
      designation: e.designation,
      fromDate: e.fromDate,
      toDate: e.toDate,
      reasonForLeaving: e.reasonForLeaving,
      exitProcessed: e.exitProcessed,
      workDescription: e.workDescription,
      keySkills: e.keySkills,
    })),
    domicile: {
      state: input.domicileState,
      placeOfBirth: input.placeOfBirth,
      nativeDistrict: input.nativeDistrict,
      permanentAddress: [input.permanentAddress.line, input.permanentAddress.taluka, input.permanentAddress.district, input.permanentAddress.state].filter(Boolean).join(", "),
      durationOfStay: `${input.yearsAtPermanentAddress} years`,
      schoolingInState: input.schoolingInState,
      motherTongue: input.motherTongue,
      localBody: input.localBody,
      criminalCase: input.criminalCase,
      policeJurisdiction: input.policeJurisdiction,
    },
    nominees: [input.nominee],
  });

  const others = (
    [["Voter card", input.voterNo], ["Passport", input.passportNo], ["Driving license", input.drivingLicenceNo], ["Ration card", input.rationCardNo], ["Residence proof", input.residenceProofNo]] as const
  ).flatMap(([document, number]) => (number ? [{ document, number }] : []));
  const groups: Partial<Record<SensitiveGroup, unknown>> = {
    contactExtra: { whatsapp: input.whatsapp, personalEmail: input.email },
    identity: { aadhaarLast4: input.aadhaarNo, aadhaarName: input.aadhaarName, pan: input.pan, panName: input.panName, panFatherName: input.panFatherName, others },
    bank: { bank: input.bankName, branch: input.bankBranch, accountHolder: input.accountHolder, accountNumber: input.accountNumber, ifsc: input.ifsc, upi: input.upi },
    epfo: {
      uan: input.uan,
      pfNo: input.pfNo,
      pfDeductionChoice: input.pfDeductionChoice,
      esicIpNo: input.esicNo,
      esicCovered: input.esicNo ? "Yes" : undefined,
      previousEmployers: input.employment
        .filter((e) => e.epfoNo || e.esicCode || e.exitProcessed)
        .map((e) => ({ employer: e.employer, epfoNo: e.epfoNo, exitProcessed: e.exitProcessed, esicCode: e.esicCode })),
    },
    family: {
      fatherName: input.fatherName,
      fatherDob: input.fatherDob,
      fatherOccupation: input.fatherOccupation,
      motherName: input.motherName,
      motherDob: input.motherDob,
      motherOccupation: input.motherOccupation,
      dependants: input.dependants,
      children: [],
    },
    category: {
      religion: input.religion,
      category: input.category,
      caste: input.caste,
      subCaste: input.subCaste,
      disability: input.disability,
      hasCasteCertificate: input.hasCasteCertificate,
      casteCertificateIssuedBy: input.hasCasteCertificate === "Yes" ? input.casteCertificateIssuedBy : undefined,
    },
    salary: { previous: input.employment.filter((e) => e.monthlySalary).map((e) => ({ employer: e.employer, salary: `₹${e.monthlySalary} per month` })) },
  };

  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    let candidateId = "";
    for (let attempt = 0; attempt < 3 && !candidateId; attempt++) {
      try {
        const c = await tx.candidate.create({
          data: {
            sourceConnectionId,
            sourceEmployeeCode: newCode(),
            fullName,
            gender: input.gender,
            employeeType: input.employeeType,
            districtId: input.districtId,
            departmentHeadId: input.departmentHeadId,
            departmentId: input.departmentId,
            subProjectId: input.subProjectId,
            designationId: input.designationId,
            joiningDate: input.joiningDate ? new Date(input.joiningDate) : null,
            isPresent: true,
            sourceStatus: "Active",
            contentHash: "app",
            lastSyncedAt: now,
            profileSyncedAt: now,
            origin: opts.registrationId ? "REGISTRATION" : "ADMIN",
            createdById: actor.id,
          },
          select: { id: true },
        });
        candidateId = c.id;
      } catch (e) {
        if ((e as { code?: string }).code !== "P2002") throw e; // retry only on a code collision
      }
    }
    if (!candidateId) throw new Error("Could not allocate an employee code.");

    const hasPersonal = !isEmptyPersonal(personal);
    await tx.candidateProfile.create({
      data: {
        candidateId,
        mobile: input.mobile,
        officialEmail: input.officialEmail ?? null,
        ...(hasPersonal
          ? { personalEncrypted: encryptSecret(JSON.stringify(personal), undefined, personalAad(candidateId)), personalHash: personalHash(personal), personalSyncedAt: now }
          : {}),
      },
    });

    for (const [g, raw] of Object.entries(groups) as [SensitiveGroup, unknown][]) {
      const data = SENSITIVE_GROUPS[g].schema.parse(raw);
      if (isEmptyGroup(data)) continue;
      await tx.candidateSensitiveData.create({
        data: { candidateId, group: g, encrypted: encryptSecret(JSON.stringify(data), undefined, sensitiveAad(candidateId, g)), hash: groupHash(data), syncedAt: now },
      });
    }

    if (opts.registrationId) {
      const r = await tx.candidateRegistration.updateMany({
        where: { id: opts.registrationId, status: "PENDING" },
        data: { status: "APPROVED", candidateId, reviewedById: actor.id, reviewedAt: now },
      });
      if (!r.count) throw new Error("REGISTRATION_TAKEN");
    }
    return candidateId;
  });
}

/** One uploaded file from the Add employee form, already checked. */
export type Upload = { kind: DocumentKind; slot: number; name: string; mime: string; bytes: Uint8Array };

/**
 * Reads the form's files (`file.<KIND>` or `file.<KIND>.<slot>`). The real type comes from the
 * file's bytes, not its name: only JPG, PNG and PDF up to 2 MB are taken, and ClamAV scans each one
 * when it is configured. Returns field errors keyed by the input name.
 */
export async function readUploads(fd: FormData, { requireAll = true }: { requireAll?: boolean } = {}): Promise<{ uploads: Upload[]; fieldErrors: Record<string, string> }> {
  const uploads: Upload[] = [];
  const fieldErrors: Record<string, string> = {};
  for (const [key, value] of fd.entries()) {
    if (!key.startsWith("file.") || typeof value === "string" || value.size === 0) continue;
    const [, kind, slotStr] = key.split(".");
    const slot = slotStr === undefined ? 0 : Number(slotStr);
    if (!isDocumentKind(kind) || !Number.isInteger(slot) || slot < 0 || slot > 20) continue;
    const generated = kind === "ONBOARDING_FORM";
    if (value.size > (generated ? FORM_PDF_MAX_BYTES : UPLOAD_MAX_BYTES)) {
      fieldErrors[key] = generated ? "The generated form is too large" : "The file is larger than 2 MB";
      continue;
    }
    const bytes = new Uint8Array(await value.arrayBuffer());
    const mime = sniffMime(bytes);
    if (!mime || !(generated ? ["application/pdf"] : ["image/jpeg", "image/png", "application/pdf"]).includes(mime)) {
      fieldErrors[key] = "Use a JPG, JPEG, PNG or PDF file";
      continue;
    }
    const scan = await scanBytes(bytes).catch(() => null);
    if (!scan) {
      fieldErrors[key] = "The virus scanner is not reachable. Try again in a minute";
      continue;
    }
    if (scan.result === "infected") {
      fieldErrors[key] = "This file was rejected by the virus scanner";
      continue;
    }
    uploads.push({ kind, slot, name: value.name.slice(0, 200) || `${kind}.${DOCUMENT_MIME_EXT[mime]}`, mime, bytes });
  }
  for (const kind of requireAll ? REQUIRED_UPLOADS : []) {
    if (!uploads.some((u) => u.kind === kind) && !fieldErrors[`file.${kind}`]) fieldErrors[`file.${kind}`] = `Upload the ${DOCUMENT_DEFS[kind].label.toLowerCase()}`;
  }
  return { uploads, fieldErrors };
}

/** Stores checked uploads for a new employee. Identity and bank files are AES-256-GCM encrypted at rest, like synced ones. */
export async function storeUploads(candidateId: string, uploads: Upload[]) {
  const storage = new LocalFileStorage();
  const now = new Date();
  for (const u of uploads) {
    const sha = sha256Hex(u.bytes);
    const encrypted = DOCUMENT_DEFS[u.kind].identity;
    const storageKey = documentKey(candidateId, u.kind, sha, DOCUMENT_MIME_EXT[u.mime]!);
    await storage.put(storageKey, encrypted ? encryptBytes(u.bytes, documentAad(candidateId, u.kind, sha)) : u.bytes);
    await prisma.candidateDocument.upsert({
      where: { candidateId_kind_slot: { candidateId, kind: u.kind, slot: u.slot } },
      create: {
        candidateId, kind: u.kind, slot: u.slot, status: "STORED", originalName: u.name, mimeType: u.mime, sizeBytes: u.bytes.byteLength,
        sha256: sha, storageKey, sourceRef: "app-upload", scanStatus: process.env.CLAMAV_HOST ? "clean" : "skipped", encrypted, lastSyncedAt: now,
      },
      update: {},
    });
  }
}
