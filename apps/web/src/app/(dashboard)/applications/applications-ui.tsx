import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, BriefcaseBusiness, ChevronDown, type LucideIcon } from "lucide-react";
import heroBackground from "@/assets/applications-hero.webp";
import { cn } from "@/lib/utils";

/** Page heading for the job-application screens: icon tile, title and description over the illustrated banner. */
export function ApplicationsHero({ title, description, actions }: {
  title: string; description: React.ReactNode; actions?: React.ReactNode;
}) {
  return (
    <div className="@container relative mb-5 overflow-hidden rounded-2xl bg-gradient-to-r from-card to-primary/10 px-6 py-8 shadow-card ring-1 ring-border/70 sm:py-10">
      {/* The banner art only shows when the heading is wide enough for the text to stay clear of it. */}
      <Image
        src={heroBackground} alt="" aria-hidden fill priority sizes="(min-width: 1024px) 80vw, 100vw"
        className="pointer-events-none hidden object-cover object-right @4xl:block"
      />

      <div className="relative flex min-w-0 items-center gap-4 @lg:gap-5 @4xl:max-w-[58%]">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-card text-primary shadow-sm @lg:size-20">
          <BriefcaseBusiness className="size-7 @lg:size-9" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-brand-navy @lg:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground @lg:text-base">{description}</p>
          {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
        </div>
      </div>
    </div>
  );
}

/** Column heading with a leading icon. */
export function IconTh({ icon: Icon, children, className }: { icon: LucideIcon; children: React.ReactNode; className?: string }) {
  return (
    <th scope="col" className={cn("px-4 py-4 align-middle text-sm font-semibold text-brand-navy", className)}>
      <span className="inline-flex items-center gap-2.5">
        <Icon className="size-5 shrink-0" aria-hidden />
        <span className="whitespace-nowrap leading-tight">{children}</span>
      </span>
    </th>
  );
}

const PILL: Record<string, string> = {
  PENDING: "bg-success/10 text-success",
  UNDER_REVIEW: "bg-brand-blue/10 text-brand-blue",
  SHORTLISTED: "bg-violet-100 text-violet-800",
  SELECTED: "bg-success/10 text-success",
  REJECTED: "bg-destructive/10 text-destructive",
};

/** Status label as a soft pill with a dot. `tone` is the raw status, or omitted for drafts. */
export function StatusPill({ tone, children }: { tone?: string | null; children: React.ReactNode }) {
  return (
    <span className={cn(
      "inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium",
      (tone && PILL[tone]) ?? "bg-warning/15 text-amber-800",
    )}>
      <span className="size-2 rounded-full bg-current" aria-hidden /> {children}
    </span>
  );
}

/** Native select with a leading icon and a chevron, for GET filter forms. */
export function IconSelect({ label, name, value, icon: Icon, options }: {
  label: string; name: string; value: string; icon: LucideIcon; options: { id: string; name: string }[];
}) {
  return (
    <label className="grid min-w-0 gap-2 text-sm font-medium text-brand-navy">
      {label}
      <span className="relative">
        <Icon className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-primary" aria-hidden />
        <select
          key={`${name}-${value}`} name={name} defaultValue={value}
          className="h-12 w-full min-w-0 appearance-none truncate rounded-xl border border-input bg-card pl-11 pr-10 text-sm font-normal text-foreground shadow-2xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-brand-navy" aria-hidden />
      </span>
    </label>
  );
}

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";

/** Heading for one application: a back link, the applicant's initials, name, a reference line and the status. */
export function DetailHeader({ back, name, meta, status }: {
  back: { href: string; label: string }; name: string; meta: React.ReactNode; status: React.ReactNode;
}) {
  return (
    <div className="mb-6 space-y-4">
      <Link href={back.href} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary">
        <ArrowLeft className="size-4" aria-hidden /> {back.label}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-card p-5 shadow-card ring-1 ring-border/70 sm:p-6">
        <div className="flex min-w-0 items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-lg font-bold text-primary" aria-hidden>
            {initials(name)}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight text-brand-navy sm:text-3xl">{name}</h1>
            <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">{meta}</p>
          </div>
        </div>
        {status}
      </div>
    </div>
  );
}

/** Card title with a leading icon, matching the table headings. */
export function SectionTitle({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2.5 text-base font-semibold text-brand-navy">
      <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" aria-hidden /></span>
      {children}
    </span>
  );
}

/** One labelled fact in the stacked (small-screen) application card. */
export function CardFact({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="font-medium text-brand-navy">{children}</dd>
      </div>
    </div>
  );
}
