"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@di/db";
import { PREFIXES } from "@/lib/validation/onboarding";
import { requireUser } from "@/server/auth/session";
import { audit } from "@/server/security/audit";
import { checkOrgChoice } from "@/server/services/onboarding.service";
import { findPosition, JOB_POSITIONS } from "@/lib/jobs";
import { findOffice } from "@/lib/jobs-offices";
import { isJobOfficeAvailable } from "@/server/services/job-vacancy.service";
import { districtInScope } from "@/server/auth/scope";
import { BASE_PATH, withBase } from "@/lib/base-path";

export type CandidateLinkState = { ok?: boolean; link?: string; error?: string; fieldErrors?: Record<string, string> } | undefined;

const schema = z.object({
  departmentHeadId: z.string().min(1),
  departmentId: z.string().min(1),
  subProjectId: z.string().optional(),
  designationId: z.string().min(1),
  prefix: z.enum(PREFIXES),
  lastName: z.string().trim().min(1).max(60),
  firstName: z.string().trim().min(1).max(60),
  fatherName: z.string().trim().min(1).max(150),
  aadhaar: z.string().regex(/^\d{12}$/, "Aadhaar number must be 12 digits"),
  mobile: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  districtId: z.string().min(1),
  taluka: z.string().trim().min(1),
  officeId: z.string().regex(/^o\d{4}$/),
});

export async function createCandidateLinkAction(_prev: CandidateLinkState, formData: FormData): Promise<CandidateLinkState> {
  const user = await requireUser("candidates:create");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { error: "Please check the highlighted fields.", fieldErrors };
  }
  const data = parsed.data;
  const orgError = await checkOrgChoice({
    departmentHeadId: data.departmentHeadId,
    departmentId: data.departmentId,
    subProjectId: data.subProjectId,
    designationId: data.designationId,
  });
  if (orgError) return { error: orgError };

  const district = await prisma.district.findUnique({ where: { id: data.districtId }, select: { id: true, name: true } });
  if (!district || !districtInScope(user, district.id)) return { error: "Choose a valid district.", fieldErrors: { districtId: "Choose a district" } };
  const positionSlug = districtNameToSlug(district.name);
  const position = positionSlug ? findPosition(positionSlug) : undefined;
  const office = findOffice(data.officeId);
  if (!position || !office || !office.vacant || office.positionSlug !== position.slug || office.taluka !== data.taluka) {
    return { error: "The selected district, taluka and job position do not match.", fieldErrors: { officeId: "Choose a valid job position" } };
  }
  if (!(await isJobOfficeAvailable(office.id))) {
    return { error: "This position has already been filled. Choose another position.", fieldErrors: { officeId: "This position is filled" } };
  }

  const fullName = `${data.firstName} ${data.lastName}`.replace(/\s+/g, " ").trim();
  const [, reg] = await prisma.$transaction([
    prisma.candidateAccount.createMany({ data: [{ mobile: data.mobile }], skipDuplicates: true }),
    prisma.candidateRegistration.create({
      data: {
        departmentHeadId: data.departmentHeadId,
        departmentId: data.departmentId,
        subProjectId: data.subProjectId || null,
        designationId: data.designationId,
        prefix: data.prefix,
        firstName: data.firstName,
        lastName: data.lastName,
        fatherName: data.fatherName,
        aadhaarLast4: data.aadhaar.slice(-4),
        districtId: data.districtId,
        taluka: data.taluka,
        positionSlug: position.slug,
        officeId: data.officeId,
        fullName,
        mobile: data.mobile,
      },
      select: { id: true },
    }),
  ]);
  await audit("REGISTRATION_SUBMIT", { userId: user.id, target: reg.id, metadata: { generatedForCandidate: true, position: position.slug, office: data.officeId } });
  revalidatePath("/registrations");
  revalidatePath("/applications");
  revalidatePath("/applications/hr");
  const path = "/register/" + reg.id;
  const publicUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "");
  // NEXT_PUBLIC_APP_URL may be the bare origin or already include the base path; the link must carry it exactly once.
  const link = publicUrl
    ? (BASE_PATH && !publicUrl.endsWith(BASE_PATH) ? publicUrl + withBase(path) : publicUrl + path)
    : new URL(withBase(path), process.env.AUTH_URL || "http://localhost:3000").href;
  return { ok: true, link };
}

function districtNameToSlug(name: string) {
  const normalized = name.toUpperCase().replace(/\s+/g, " ").trim();
  const fromLib = JOB_POSITIONS.find((p) => p.dbName === normalized);
  return fromLib?.slug;
}
