"use client";

import { Check } from "lucide-react";
import { cn } from "cn";
import { DECLARATIONS } from "@/lib/validation/declarations";

/**
 * Step 9 · "Candidate declaration & consent forms". Each statement is shown in English and Marathi;
 * its checkbox card turns green when ticked. Not-applicable declarations are greyed out and not sent.
 */
export function DeclarationStep({
  ticked,
  onToggle,
  required,
  errors,
  notApplicable,
}: {
  ticked: Set<string>;
  onToggle: (key: string, on: boolean) => void;
  required: string[];
  errors: Record<string, string>;
  /** key → why it does not apply (e.g. a UAN was entered). */
  notApplicable: Record<string, string>;
}) {
  return (
    <div className="space-y-6">
      {DECLARATIONS.map((section) => (
        <section key={section.key} className="space-y-3 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <h3 className="rounded-md border-l-4 border-brand-orange bg-brand-orange/5 px-3 py-2 text-sm font-semibold text-brand-navy sm:text-base">{section.title}</h3>
          {section.heading && <p className="text-sm font-semibold uppercase tracking-wide text-brand-navy">{section.heading}</p>}
          {section.intro && (
            <div className="space-y-1.5 text-justify text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
              <p>{section.intro.en}</p>
              <p lang="mr" className="text-foreground/80">{section.intro.mr}</p>
            </div>
          )}
          {section.items.map((item) => {
            const na = notApplicable[item.key];
            const on = !na && ticked.has(item.key);
            const id = `decl-${item.key}`;
            const error = errors[`decl.${item.key}`];
            return (
              <div key={item.key} className="space-y-2">
                {item.statement && (
                  <div className="space-y-1 text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
                    <p>{item.statement.en}</p>
                    <p lang="mr" className="text-foreground/80">{item.statement.mr}</p>
                  </div>
                )}
                <label
                  htmlFor={id}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                    on ? "border-success/40 bg-success/10" : "border-primary/15 bg-primary/5 hover:bg-primary/10",
                    na && "cursor-not-allowed opacity-60",
                    error && "border-destructive",
                  )}
                >
                  <span className="relative mt-0.5 grid size-5 shrink-0 place-items-center">
                    <input
                      id={id}
                      type="checkbox"
                      name={`decl.${item.key}`}
                      checked={on}
                      disabled={!!na}
                      required={required.includes(item.key)}
                      onChange={(e) => onToggle(item.key, e.target.checked)}
                      className="peer absolute inset-0 cursor-pointer appearance-none rounded border border-input bg-card checked:border-primary checked:bg-primary disabled:cursor-not-allowed"
                    />
                    <Check className="pointer-events-none relative size-3.5 text-primary-foreground opacity-0 peer-checked:opacity-100" />
                  </span>
                  <span className="min-w-0 text-sm">
                    <span className="block font-medium text-brand-navy">{item.title}</span>
                    <span className="block text-muted-foreground">{item.text}</span>
                    {na && <span className="mt-1 block text-xs font-medium text-foreground">{na}</span>}
                    {error && <span className="mt-1 block text-xs text-destructive">{error}</span>}
                  </span>
                </label>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
