"use client";

import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/forms/onboarding-fields";
import type { OrgTree } from "@/server/services/onboarding.service";
import { registerAction } from "./actions";

type PublicOrg = Pick<OrgTree, "heads" | "projects" | "subProjects" | "designations" | "allProjects" | "allDesignations">;

export function RegisterForm({ org }: { org: PublicOrg }) {
  const [state, action, pending] = useActionState(registerAction, undefined);
  const [headId, setHeadId] = useState("");
  const errors = state?.fieldErrors ?? {};
  const projects = (headId && org.projects[headId]) || org.allProjects;
  const subProjects = headId ? (org.subProjects[headId] ?? []) : [];
  const designations = (headId && org.designations[headId]) || org.allDesignations;
  const opts = (list: { id: string; name: string }[]) => list.map((o) => ({ value: o.id, label: o.name }));

  if (state?.ok) {
    return (
      <Alert className="border-success/30 bg-success/5 text-success">
        <CheckCircle2 />
        <AlertDescription className="text-success">
          Thank you. Your registration was received. The office will review it and contact you on your mobile number.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <form action={action} className="space-y-4">
      {state?.error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      {/* Honeypot: hidden from people, filled by bots. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />

      <SelectField label="Department" name="departmentHeadId" options={opts(org.heads)} required errors={errors} value={headId} onChange={(e) => setHeadId(e.target.value)} />
      <SelectField key={`p-${headId}`} label="Select project name" name="departmentId" options={opts(projects)} required errors={errors} disabled={!headId} />
      <SelectField
        key={`s-${headId}`}
        label="Select sub-project name"
        name="subProjectId"
        options={opts(subProjects)}
        required={subProjects.length > 0}
        errors={errors}
        disabled={!headId || subProjects.length === 0}
        placeholder={headId && subProjects.length === 0 ? "No sub-projects for this department" : "-- Select --"}
      />
      <SelectField key={`d-${headId}`} label="Select designation" name="designationId" options={opts(designations)} required errors={errors} disabled={!headId} />
      <TextField label="Mobile number" name="mobile" required errors={errors} inputMode="numeric" pattern="[6-9]\d{9}" maxLength={10} placeholder="Enter 10-digit mobile number" title="10-digit mobile number" />
      <TextField label="Candidate name" name="fullName" required errors={errors} maxLength={150} placeholder="Full name as on Aadhaar" autoComplete="name" />

      <Button type="submit" size="lg" className="h-10 w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Send />}
        {pending ? "Submitting…" : "Register"}
      </Button>
    </form>
  );
}
