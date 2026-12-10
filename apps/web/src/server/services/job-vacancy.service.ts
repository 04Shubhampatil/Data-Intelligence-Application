import "server-only";
import { prisma } from "@di/db";
import { ALL_OFFICES, TALUKA_OPTIONS, findOffice, withVacancyClaims } from "@/lib/jobs-offices";

export async function getJobVacancySnapshot() {
  const claims = await prisma.jobOfficeClaim.findMany({ select: { officeId: true } });
  const claimedOfficeIds = new Set(claims.map((claim) => claim.officeId));
  const availableByPosition: Record<string, number> = {};
  const availableByPositionAndTaluka: Record<string, Record<string, number>> = {};

  for (const office of withVacancyClaims(ALL_OFFICES, claimedOfficeIds)) {
    if (!office.vacant) continue;
    availableByPosition[office.positionSlug] = (availableByPosition[office.positionSlug] ?? 0) + 1;
    const talukas = availableByPositionAndTaluka[office.positionSlug] ??= {};
    talukas[office.taluka] = (talukas[office.taluka] ?? 0) + 1;
  }

  const talukas = Object.fromEntries(
    Object.entries(TALUKA_OPTIONS).map(([slug, options]) => [
      slug,
      options.map((option) => ({
        ...option,
        vacant: availableByPositionAndTaluka[slug]?.[option.name] ?? 0,
      })),
    ]),
  );
  const totalAvailable = Object.values(availableByPosition).reduce((sum, count) => sum + count, 0);

  return { claimedOfficeIds, availableByPosition, talukas, totalAvailable };
}

export async function isJobOfficeAvailable(officeId: string) {
  const office = findOffice(officeId);
  if (!office?.vacant) return false;
  return !(await prisma.jobOfficeClaim.findUnique({ where: { officeId }, select: { officeId: true } }));
}
