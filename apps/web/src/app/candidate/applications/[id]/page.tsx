import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PublicShell } from "@/app/jobs/public-shell";
import { ApplicationFacts, applicationDateTime, ApplicationProgress } from "@/components/application-progress";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { withBase } from "@/lib/base-path";
import { JOB, STATUS_LABEL } from "@/lib/jobs";
import { candidateSession } from "@/server/auth/candidate-session";
import { applicationAnswers, filesOf, getCandidateApplication, isMobileVerifiedApplication } from "@/server/services/job-application.service";

export const metadata = { title: "View application" };

export default async function CandidateApplicationPage({ params }: PageProps<"/candidate/applications/[id]">) {
  const session = await candidateSession();
  if (!session) redirect("/candidate/login");
  const { id } = await params;
  const application = await getCandidateApplication(id, session.mobile);
  if (!application) notFound();
  // Public-form applications were never OTP-verified: show their status, but not the answers or documents.
  const verified = isMobileVerifiedApplication(application);
  const answers = verified ? applicationAnswers(application) : null;
  const files = verified ? filesOf(application) : [];
  return (
    <PublicShell>
      <Button className="mb-4" asChild variant="outline"><Link href="/candidate/applications">Back to My Applications</Link></Button>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <CardTitle>{application.registration?.designation?.name ?? JOB.title}</CardTitle>
            <Badge variant="secondary">{STATUS_LABEL[application.status]}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <ApplicationFacts facts={[
            ["Application ID", application.id], ["Applicant", verified ? application.fullName : undefined], ["Mobile", application.mobile],
            ["Department", application.registration?.departmentHead.name], ["Project", application.registration?.department?.name],
            ["Sub-project", application.registration?.subProject?.name], ["Dispensary", application.office],
            ["Submitted on", applicationDateTime(application.createdAt)], ["Last updated", applicationDateTime(application.reviewedAt ?? application.createdAt)],
            ["Email", answers?.email], ["Aadhaar ending in", answers?.aadhaarNo],
          ]} />
          <ApplicationProgress percent={100} />
          {!verified && (
            <p className="text-sm text-muted-foreground">
              This application was sent from the public jobs page, so its form and documents are not shown here. Contact the office if you need a copy.
            </p>
          )}
          {files.length > 0 && (
            <div className="border-t pt-4">
              <h2 className="mb-2 font-semibold">Submitted form and documents</h2>
              <ul className="space-y-2 text-sm">
                {files.map((file, index) => (
                  <li key={file.key} className="break-all">
                    <a className="font-medium text-primary underline" href={withBase("/candidate/applications/" + id + "/documents/" + index)}>{file.name}</a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </PublicShell>
  );
}
