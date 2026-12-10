"use client";

import { useState } from "react";
import Form from "next/form";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TalukaOption } from "@/lib/jobs-offices";
import { placeLabel } from "@/lib/marathi-english";

const control =
  "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60";

export type DistrictOption = { slug: string; district: string; districtMr: string; vacant: number };

/** Step one of the jobs page: the applicant picks a district, then a taluka of that district. */
export function LocationPicker({
  districts,
  talukas,
  district: initialDistrict = "",
  taluka: initialTaluka = "",
}: {
  districts: DistrictOption[];
  talukas: Record<string, TalukaOption[]>;
  district?: string;
  taluka?: string;
}) {
  const [district, setDistrict] = useState(initialDistrict);
  const [taluka, setTaluka] = useState(initialTaluka);
  const options = (district ? (talukas[district] ?? []) : []).filter((t) => t.vacant > 0)
    .map((t) => ({ ...t, label: placeLabel(t.name) }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return (
    <Form action="/jobs" scroll={false} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label className="space-y-1.5 text-sm font-medium">
        <span>District <span className="text-destructive">*</span> <span lang="mr" className="font-normal text-muted-foreground">· जिल्हा</span></span>
        <select
          name="district"
          required
          value={district}
          onChange={(e) => {
            setDistrict(e.target.value);
            setTaluka("");
          }}
          className={control}
        >
          <option value="">- Select district -</option>
          {districts.map((d) => (
            <option key={d.slug} value={d.slug}>
              {d.district}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1.5 text-sm font-medium">
        <span>Taluka <span lang="mr" className="font-normal text-muted-foreground">· तालुका</span></span>
        <select name={taluka ? "taluka" : undefined} value={taluka} onChange={(e) => setTaluka(e.target.value)} disabled={!district} className={control}>
          <option value="">{district ? "All talukas" : "Select a district first"}</option>
          {options.map((t) => (
            <option key={t.name} value={t.name}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" size="lg" className="h-11" disabled={!district}>
        <Search /> Show positions
      </Button>
    </Form>
  );
}
