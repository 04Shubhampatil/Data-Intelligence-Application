"use client";

import { useActionState, useState } from "react";
import { AlertCircle, Copy, Link2, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectField, TextField, type FieldErrors } from "@/components/forms/onboarding-fields";
import { PREFIXES } from "@/lib/validation/onboarding";
import type { OrgTree } from "@/server/services/onboarding.service";
import type { Office } from "@/lib/jobs-offices";
import { createCandidateLinkAction, type CandidateLinkState } from "./link-actions";

type JobDistrict = { id: string; name: string; slug: string };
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>Admin registration</CardTitle>
        <CardDescription>Enter the candidate&apos;s basic details, select the job position, and generate a unique application link.</CardDescription>
      </CardHeader>
      <CardContent>
        {state?.error && (
          <Alert variant="destructive" className="mb-5">
            <AlertCircle />
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        )}
        {state?.ok && state.link && (
          <Alert className="mb-5 border-success/30 bg-success/5">
            <Link2 />
            <AlertDescription>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <input readOnly value={state.link} className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm" onFocus={(e) => e.target.select()} />
                <Button type="button" variant="outline" onClick={copyLink}>{copied ? "Copied" : "Copy link"} {!copied && <Copy />}</Button>
              </div>
            </AlertDescription>
          </Alert>
        )}
        <form action={action} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SelectField label="Department" name="departmentHeadId" options={opts(org.heads)} required errors={errors} value={headId} onChange={(e) => selectDepartment(e.target.value)} />
            <SelectField
              label="Project"
              name="departmentId"
              options={opts(projects)}
              required
              errors={errors}
              value={projectId}
              onChange={(e) => { setProjectId(e.target.value); setSubProjectId(""); }}
              disabled={!headId}
            />
            <SelectField
              label="Sub-project"
              name="subProjectId"
              options={opts(subProjects)}
              required={subProjects.length > 0}
              errors={errors}
              value={subProjectId}
              onChange={(e) => setSubProjectId(e.target.value)}
              disabled={!headId || subProjects.length === 0}
              placeholder={headId && subProjects.length === 0 ? "No sub-projects" : "-- Select --"}
            />
            <SelectField key={`designation-${headId}`} label="Designation" name="designationId" options={opts(designations)} required errors={errors} disabled={!headId} />
            <SelectField label="Prefix" name="prefix" options={PREFIXES} required errors={errors} placeholder="- Select -" />
            <TextField label="Last name" name="lastName" required errors={errors} maxLength={60} />
            <TextField label="First name" name="firstName" required errors={errors} maxLength={60} />
            <TextField label="Father's / husband's name" name="fatherName" required errors={errors} maxLength={150} />
            <TextField
              label="Aadhaar card number"
              name="aadhaar"
              required
              errors={errors}
              inputMode="numeric"
              pattern="\d{12}"
              maxLength={12}
              title="12 digits"
              placeholder="Enter 12-digit Aadhaar number"
              autoComplete="off"
              onChange={(e) => {
                const clean = e.target.value.replace(/\D/g, "").slice(0, 12);
                if (clean !== e.target.value) e.target.value = clean;
              }}
            />
            <TextField label="Mobile number" name="mobile" required errors={errors} inputMode="numeric" pattern="[6-9]\d{9}" maxLength={10} title="10-digit mobile number" />
            <SelectField
              label="District"
              name="districtId"
              options={jobDistricts.map((d) => ({ value: d.id, label: d.name }))}
              required
              errors={errors}
              value={districtId}
              onChange={(e) => { setDistrictId(e.target.value); setTaluka(""); setOfficeId(""); }}
            />
            <SelectField
              label="Taluka"
              name="taluka"
              options={talukaOptions.map((t) => ({ value: t.name, label: `${t.name} (${t.vacant ? `${t.vacant} vacant` : "Filled"})` }))}
              required
              errors={errors}
              value={taluka}
              onChange={(e) => { setTaluka(e.target.value); setOfficeId(""); }}
              disabled={!districtId}
            />
            <SelectField
              label="Job position"
              name="officeId"
              options={positionOptions.map((o) => ({ value: o.id, label: o.name }))}
              required
              errors={errors}
              value={officeId}
              onChange={(e) => setOfficeId(e.target.value)}
              disabled={!taluka || positionOptions.length === 0}
              placeholder={taluka && positionOptions.length === 0 ? "Filled" : "-- Select position --"}
            />
          </div>
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Link2 />}
            {pending ? "Generating…" : "Generate link"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
