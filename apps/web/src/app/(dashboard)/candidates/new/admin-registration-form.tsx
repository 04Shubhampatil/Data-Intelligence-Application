"use client";

import { useActionState, useState } from "react";
import { placeLabel } from "@/lib/marathi-english";
import {
  AlertCircle, BriefcaseBusiness, Check, CircleCheck, Copy, ExternalLink, Link2, Loader2, MapPin, Send, UserRound, type LucideIcon,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField, TextField, type FieldErrors } from "@/components/forms/onboarding-fields";
import { PREFIXES } from "@/lib/validation/onboarding";
import type { OrgTree } from "@/server/services/onboarding.service";
import type { Office } from "@/lib/jobs-offices";
import { createCandidateLinkAction, type CandidateLinkState } from "./link-actions";

type JobDistrict = { id: string; name: string; slug: string };
const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label);

type Talukas = Record<string, { name: string; vacant: number; total: number }[]>;

export function AdminRegistrationForm({ org, jobDistricts, talukas, offices }: {
  org: OrgTree;
  jobDistricts: JobDistrict[];
  talukas: Talukas;
  offices: Record<string, Record<string, Office[]>>;
}) {
  const [state, action, pending] = useActionState(createCandidateLinkAction, undefined as CandidateLinkState);
  const [headId, setHeadId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [subProjectId, setSubProjectId] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [taluka, setTaluka] = useState("");
  const [officeId, setOfficeId] = useState("");
  const [copied, setCopied] = useState(false);
  const errors: FieldErrors = state?.fieldErrors ?? {};
  const selectedDistrict = jobDistricts.find((d) => d.id === districtId);
  const talukaOptions = selectedDistrict ? talukas[selectedDistrict.slug] ?? [] : [];
  const positionOptions = selectedDistrict && taluka ? offices[selectedDistrict.slug]?.[taluka]?.filter((o) => o.vacant) ?? [] : [];
  const projects = (headId && org.projects[headId]) || org.allProjects;
  const subProjects = headId ? org.subProjects[headId] ?? [] : [];
  const designations = (headId && org.designations[headId]) || org.allDesignations;
  const opts = (list: { id: string; name: string }[]) => list.map((o) => ({ value: o.id, label: o.name }));

  const selectDepartment = (id: string) => {
    setHeadId(id);
    setProjectId("");
    setSubProjectId("");
    if (org.heads.find((head) => head.id === id)?.name.trim().toUpperCase() !== "DDUGKY") return;

    const project = org.projects[id]?.find((option) => option.name.trim().toUpperCase() === "DDUGKY STATE");
    const subProject = org.subProjects[id]?.find((option) => option.name.trim().toUpperCase() === "STATE MANAGEMENT OFFICE - DDUGKY");
    setProjectId(project?.id ?? "");
    setSubProjectId(subProject?.id ?? "");
  };

  const copyLink = async () => {
    if (!state?.link) return;
    await navigator.clipboard.writeText(state.link);
    setCopied(true);
  };

  const field = "h-11 rounded-xl";

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-5">
        {state?.error && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        )}
        {state?.ok && state.link && (
          <div role="status" className="rounded-2xl bg-success/5 p-5 ring-1 ring-success/30">
            <div className="mb-3 flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-full bg-success/15 text-success"><CircleCheck className="size-5" aria-hidden /></span>
              <div>
                <p className="font-semibold text-brand-navy">Application link ready</p>
                <p className="text-sm text-muted-foreground">Share it with the candidate to complete the rest of the form.</p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative min-w-0 flex-1">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input
                  readOnly value={state.link} aria-label="Application Link"
                  className="h-11 w-full min-w-0 rounded-xl border bg-card pl-9 pr-3 text-sm" onFocus={(e) => e.target.select()}
                />
              </div>
              <Button type="button" variant={copied ? "outline" : "default"} className="h-11 rounded-xl px-5" onClick={copyLink}>
                {copied ? <><Check /> Copied</> : <><Copy /> Copy link</>}
              </Button>
              <Button type="button" variant="outline" className="h-11 rounded-xl px-5" asChild>
                <a href={state.link} target="_blank" rel="noopener noreferrer"><ExternalLink /> Open</a>
              </Button>
            </div>
          </div>
        )}

        <form action={action} className="overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-border/70">
          <Section icon={BriefcaseBusiness} title="Job details" description="Department, project and designation for this candidate.">
            <SelectField label="Department" name="departmentHeadId" options={opts(org.heads)} required errors={errors} value={headId} onChange={(e) => selectDepartment(e.target.value)} className={field} />
            <SelectField
              label="Project"
              name="departmentId"
              options={opts(projects)}
              required
              errors={errors}
              value={projectId}
              onChange={(e) => { setProjectId(e.target.value); setSubProjectId(""); }}
              disabled={!headId}
              className={field}
            />
            <SelectField
              label="Sub-Project"
              name="subProjectId"
              options={opts(subProjects)}
              required={subProjects.length > 0}
              errors={errors}
              value={subProjectId}
              onChange={(e) => setSubProjectId(e.target.value)}
              disabled={!headId || subProjects.length === 0}
              placeholder={headId && subProjects.length === 0 ? "No sub-projects" : "-- Select --"}
              className={field}
            />
            <SelectField key={`designation-${headId}`} label="Designation" name="designationId" options={opts(designations)} required errors={errors} disabled={!headId} className={field} />
          </Section>

          <Section icon={UserRound} title="Candidate details" description="As written on the candidate's Aadhaar card.">
            <SelectField label="Prefix" name="prefix" options={PREFIXES} required errors={errors} placeholder="- Select -" className={field} />
            <TextField label="Last Name" name="lastName" required errors={errors} maxLength={60} className={field} />
            <TextField label="First Name" name="firstName" required errors={errors} maxLength={60} className={field} />
            <TextField label="Father's / Husband's Name" name="fatherName" required errors={errors} maxLength={150} className={field} />
            <TextField
              label="Aadhaar Card Number"
              name="aadhaar"
              required
              errors={errors}
              inputMode="numeric"
              pattern="\d{12}"
              maxLength={12}
              title="12 digits"
              placeholder="Enter 12-digit Aadhaar number"
              autoComplete="off"
              className={field}
              onChange={(e) => {
                const clean = e.target.value.replace(/\D/g, "").slice(0, 12);
                if (clean !== e.target.value) e.target.value = clean;
              }}
            />
            <TextField
              label="Mobile Number" name="mobile" required errors={errors} inputMode="numeric" pattern="[6-9]\d{9}" maxLength={10}
              title="10-digit mobile number" placeholder="10-digit mobile number" className={field}
            />
          </Section>

          <Section icon={MapPin} title="Posting location" description="Only talukas and dispensaries with a vacancy can be chosen.">
            <SelectField
              label="District"
              name="districtId"
              options={jobDistricts.map((d) => ({ value: d.id, label: d.name }))}
              required
              errors={errors}
              value={districtId}
              onChange={(e) => { setDistrictId(e.target.value); setTaluka(""); setOfficeId(""); }}
              className={field}
            />
            <SelectField
              label="Taluka"
              name="taluka"
              options={talukaOptions.filter((t) => t.vacant > 0).map((t) => ({ value: t.name, label: placeLabel(t.name) })).sort(byLabel)}
              required
              errors={errors}
              value={taluka}
              onChange={(e) => { setTaluka(e.target.value); setOfficeId(""); }}
              disabled={!districtId}
              className={field}
            />
            <SelectField
              label="Job Position"
              name="officeId"
              options={positionOptions.map((o) => ({ value: o.id, label: placeLabel(o.name) })).sort(byLabel)}
              required
              errors={errors}
              value={officeId}
              onChange={(e) => setOfficeId(e.target.value)}
              disabled={!taluka || positionOptions.length === 0}
              placeholder={taluka && positionOptions.length === 0 ? "Filled" : "-- Select position --"}
              className={field}
            />
          </Section>

          <div className="flex flex-col-reverse gap-3 border-t bg-muted/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-sm text-muted-foreground">Fields marked <span className="text-destructive">*</span> are required.</p>
            <Button type="submit" size="lg" className="h-11 rounded-xl px-6" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Link2 />}
              {pending ? "Generating…" : "Generate link"}
            </Button>
          </div>
        </form>
      </div>

      <aside className="rounded-2xl bg-card p-5 shadow-card ring-1 ring-border/70 xl:sticky xl:top-24">
        <h2 className="font-semibold text-brand-navy">How it works</h2>
        <ol className="mt-4 space-y-4">
          {[
            { icon: UserRound, title: "Enter the basics", text: "Job, candidate and posting details." },
            { icon: Link2, title: "Generate a link", text: "A unique application link is created for this candidate." },
            { icon: Send, title: "Share it", text: "The candidate opens the link, signs in with an OTP and completes the form." },
          ].map((step, i) => (
            <li key={step.title} className="flex gap-3">
              <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <step.icon className="size-4" aria-hidden />
                <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">{i + 1}</span>
              </span>
              <div>
                <p className="text-sm font-medium text-brand-navy">{step.title}</p>
                <p className="text-xs text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-5 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">Nothing is sent to MahaHRD from this page.</p>
      </aside>
    </div>
  );
}

function Section({ icon: Icon, title, description, children }: { icon: LucideIcon; title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="border-b p-5 last-of-type:border-b-0 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" aria-hidden /></span>
        <div>
          <h2 className="font-semibold text-brand-navy">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">{children}</div>
    </section>
  );
}
