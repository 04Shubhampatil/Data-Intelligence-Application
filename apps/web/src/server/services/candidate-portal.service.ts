import "server-only";
import { prisma } from "@di/db";
import { findPosition, JOB, STATUS_LABEL, type ApplicationStatus } from "@/lib/jobs";
import { findOffice } from "@/lib/jobs-offices";
import { draftStatus } from "@/lib/validation/application-progress";
import { applicationOrg, draftProgress, linkedApplicationId, registrationLookup } from "./application-draft.service";

/** Where one application stands, from the candidate's point of view. */
export type PortalStage = "NOT_STARTED" | "IN_PROGRESS" | "READY" | ApplicationStatus | "INVITATION_CLOSED";

export const STAGE_LABEL: Record<PortalStage, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  READY: "Ready to submit",
  INVITATION_CLOSED: "Rejected",
  ...STATUS_LABEL,
};

/** Status filters on My Applications; each groups one or more stages. */
export const STAGE_FILTERS = {
  incomplete: { label: "Incomplete", stages: ["NOT_STARTED", "IN_PROGRESS", "READY"] },
  submitted: { label: "Submitted", stages: ["PENDING", "UNDER_REVIEW"] },
  shortlisted: { label: "Shortlisted", stages: ["SHORTLISTED"] },
  selected: { label: "Selected", stages: ["SELECTED"] },
  rejected: { label: "Rejected", stages: ["REJECTED", "INVITATION_CLOSED"] },
} as const satisfies Record<string, { label: string; stages: readonly PortalStage[] }>;
export type StageFilter = keyof typeof STAGE_FILTERS;

export type PortalApplication = {
  id: string;
  kind: "draft" | "submitted";
  title: string;
  department: string | null;
  project: string | null;
  subProject: string | null;
  /** "Dispensary, Taluka taluka, District" for job-page applications; null for staff-generated invitations without a place. */
  location: string | null;
  stage: PortalStage;
  percent: number;
  submittedAt: Date | null;
  updatedAt: Date;
  action: { href: string; label: string } | null;
};

function placeOf(positionSlug: string | null, officeId: string | null, fallback?: { office: string | null; taluka: string | null }) {
  const position = positionSlug ? findPosition(positionSlug) : undefined;
  const office = findOffice(officeId);
  const name = office?.name ?? fallback?.office;
  const taluka = office?.taluka ?? fallback?.taluka;
  const parts = [name, taluka ? `${taluka} taluka` : null, position?.district].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

/** Every application of one candidate (drafts from staff invitations and submitted ones), newest activity first. */
export async function candidateApplications(mobile: string): Promise<PortalApplication[]> {
  const [invitations, submissions] = await prisma.$transaction([
    prisma.candidateRegistration.findMany({
      where: { mobile, ...registrationLookup, status: { in: ["PENDING", "REJECTED"] }, application: null },
      include: applicationOrg,
    }),
    prisma.jobApplication.findMany({
      where: { mobile },
      select: {
        id: true, createdAt: true, reviewedAt: true, status: true, office: true, officeId: true, taluka: true, positionSlug: true,
        registration: { select: applicationOrg },
      },
    }),
  ], { isolationLevel: "RepeatableRead" });

  const drafts = invitations.map((row): PortalApplication => {
    const { percent } = draftProgress(row);
    const label = draftStatus(percent, row.lastActivityAt);
    const stage: PortalStage = row.status === "REJECTED" ? "INVITATION_CLOSED"
      : label === "Ready to submit" ? "READY" : label === "In progress" ? "IN_PROGRESS" : "NOT_STARTED";
    return {
      id: linkedApplicationId(row.id), kind: "draft",
      title: row.designation?.name ?? JOB.title,
      department: row.departmentHead.name, project: row.department?.name ?? null, subProject: row.subProject?.name ?? null,
      location: placeOf(row.positionSlug, row.officeId),
      stage, percent, submittedAt: null, updatedAt: row.lastActivityAt ?? row.reviewedAt ?? row.createdAt,
      action: row.status === "PENDING"
        ? { href: "/register/" + row.id, label: stage === "NOT_STARTED" ? "Start application" : "Continue application" }
        : null,
    };
  });
  const submitted = submissions.map((row): PortalApplication => ({
    id: row.id, kind: "submitted",
    title: row.registration?.designation?.name ?? JOB.title,
    department: row.registration?.departmentHead.name ?? "Animal Husbandry Department",
    project: row.registration?.department?.name ?? null, subProject: row.registration?.subProject?.name ?? null,
    location: placeOf(row.positionSlug, row.officeId, { office: row.office, taluka: row.taluka }),
    stage: row.status, percent: 100, submittedAt: row.createdAt, updatedAt: row.reviewedAt ?? row.createdAt,
    action: { href: "/candidate/applications/" + row.id, label: "View application" },
  }));
  return [...drafts, ...submitted].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
}

export function applicationStats(apps: PortalApplication[]) {
  const count = (filter: StageFilter) => apps.filter((a) => (STAGE_FILTERS[filter].stages as readonly PortalStage[]).includes(a.stage)).length;
  return {
    total: apps.length,
    applied: apps.filter((a) => a.kind === "submitted").length,
    incomplete: count("incomplete"),
    submitted: count("submitted"),
    shortlisted: count("shortlisted"),
    selected: count("selected"),
    rejected: count("rejected"),
  };
}
