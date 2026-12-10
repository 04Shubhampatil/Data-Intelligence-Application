import { redirect } from "next/navigation";

/** Job openings live on the public jobs page; this old portal address forwards there. */
export default function CandidateJobsPage() {
  redirect("/jobs");
}
