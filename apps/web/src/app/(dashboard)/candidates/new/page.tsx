import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@di/db";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/server/auth/session";
import { getOrgTree } from "@/server/services/onboarding.service";
import { EmployeeWizard, type RegistrationPrefill } from "./employee-wizard";

export const metadata: Metadata = { title: "Add employee" };

export default async function NewEmployeePage({ searchParams }: PageProps<"/candidates/new">) {
  const user = await requireUser("candidates:create");
  const sp = await searchParams;
  const regId = typeof sp.registration === "string" && /^[a-z0-9]{1,40}$/i.test(sp.registration) ? sp.registration : null;

  const [org, reg] = await Promise.all([
    getOrgTree(user),
    regId
      ? prisma.candidateRegistration.findFirst({
          where: { id: regId, status: "PENDING" },
          select: { id: true, fullName: true, mobile: true, departmentHeadId: true, departmentId: true, subProjectId: true, designationId: true },
        })
      : null,
  ]);
  const registration: RegistrationPrefill | undefined = reg ?? undefined;

  return (
    <>
      <PageHeader
        title="Add employee"
        description={registration ? `Completing the registration from ${registration.fullName}.` : "Register a new employee in Data Intelligence. Nothing is sent to MahaHRD."}
        actions={
          <Button variant="outline" asChild>
            <Link href={registration ? "/registrations" : "/candidates"}>
              <ArrowLeft /> {registration ? "Registrations" : "Resource Records"}
            </Link>
          </Button>
        }
      />
      <EmployeeWizard org={org} registration={registration} />
    </>
  );
}
