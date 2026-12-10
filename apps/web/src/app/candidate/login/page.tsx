import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PublicShell } from "@/app/jobs/public-shell";
import { candidateSession } from "@/server/auth/candidate-session";
import { getJobVacancySnapshot } from "@/server/services/job-vacancy.service";
import { CandidateLoginForm } from "./login-form";

export const metadata: Metadata = { title: "Candidate sign in" };

export default async function CandidateLoginPage() {
  if (await candidateSession()) redirect("/candidate");
  const { totalAvailable } = await getJobVacancySnapshot();
  return <PublicShell wide><CandidateLoginForm openPositions={totalAvailable} /></PublicShell>;
}
