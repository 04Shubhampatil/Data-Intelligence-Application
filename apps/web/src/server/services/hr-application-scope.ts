import "server-only";
import { parsePermissions, prisma, type Prisma } from "@di/db";
import { redirect } from "next/navigation";
import { requireUser, type CurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/lib/rbac";

export const hrAssigneeSelect = { id: true, name: true, username: true } as const;
export function canReadJobApplications(user: CurrentUser) {
  return user.role === "SUPER_ADMIN" || (user.role === "HR"
    ? hasPermission(user.permissions, "applications:review_assigned")
    : hasPermission(user.permissions, "candidates:create"));
}

export async function requireApplicationReviewer() {
  const user = await requireUser();
  if (!canReadJobApplications(user)) redirect("/403");
  return user;
}

const activeAssignee = { isActive: true, role: { name: "HR" } } satisfies Prisma.UserWhereInput;

// Keep the stored permission key for existing HR accounts. Review access is global.
function hasHrReviewPermission(role: { permissions: unknown }) {
  return hasPermission(parsePermissions(role.permissions), "applications:review_assigned");
}

async function activeHrReviewer(userId: string, db: Prisma.TransactionClient = prisma) {
  const user = await db.user.findFirst({
    where: { id: userId, ...activeAssignee },
    select: { role: { select: { permissions: true } } },
  });
  return user !== null && hasHrReviewPermission(user.role);
}

export async function hrJobAccessFilter(userId: string, db: Prisma.TransactionClient = prisma) {
  return await activeHrReviewer(userId, db) ? {} : { id: { in: [] as string[] } };
}

export async function eligibleHrUsers() {
  const users = await prisma.user.findMany({
    where: activeAssignee,
    orderBy: [{ name: "asc" }, { username: "asc" }],
    select: { ...hrAssigneeSelect, role: { select: { permissions: true } } },
  });
  return users.filter((user) => hasHrReviewPermission(user.role)).map(({ id, name, username }) => ({ id, name, username }));
}

export async function assignApplicationToHr(
  actor: CurrentUser, type: "draft" | "submitted", id: string, hrId: string | null,
) {
  if (actor.role !== "SUPER_ADMIN") return false;
  return prisma.$transaction(async (tx) => {
    if (hrId && !(await activeHrReviewer(hrId, tx))) return false;
    const draftWhere = { id, status: "PENDING", officeId: { not: null }, positionSlug: { not: null }, application: null } as const;

    const result = type === "submitted"
      ? await tx.jobApplication.updateMany({ where: { id }, data: { hrAssigneeId: hrId } })
      : await tx.candidateRegistration.updateMany({ where: draftWhere, data: { hrAssigneeId: hrId } });
    return result.count === 1;
  }, { isolationLevel: "Serializable" });
}
