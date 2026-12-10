"use client";

import { useContext, useState, type ComponentProps, type ReactNode } from "react";
import { FileText, ImagePlus, X } from "lucide-react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useFilePreview, ViewFileButton } from "@/components/forms/file-preview";
import { DraftFieldsContext } from "./application-draft";

export type FieldErrors = Record<string, string>;

const control =
  "h-10 w-full min-w-0 rounded-lg border border-input bg-card px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20";

function Wrap({ label, name, required, error, hint, children, className }: { label: string; name: string; required?: boolean; error?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={name}>
        {label}
        {required && <span className="text-destructive">*</span>}
      </Label>
      {children}
      {error ? <p id={`${name}-error`} className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

type TextProps = ComponentProps<typeof Input> & { label: string; name: string; errors?: FieldErrors; hint?: ReactNode; wrapClassName?: string };

export function TextField({ label, name, errors, hint, required, wrapClassName, className, ...rest }: TextProps) {
  const saved = useContext(DraftFieldsContext)?.fields[name];
  const error = errors?.[name];
  return (
    <Wrap label={label} name={name} required={required} error={error} hint={hint} className={wrapClassName}>
      <Input id={name} name={name} required={required} aria-invalid={!!error || undefined} aria-describedby={error ? `${name}-error` : undefined} className={cn("h-10 bg-card", className)} {...rest} defaultValue={rest.value === undefined ? (rest.disabled ? rest.defaultValue : saved ?? rest.defaultValue) : undefined} />
    </Wrap>
  );
}

type SelectProps = Omit<ComponentProps<"select">, "children"> & {
  label: string;
  name: string;
  options: readonly (string | { value: string; label: string })[];
  errors?: FieldErrors;
  placeholder?: string;
  hint?: ReactNode;
  wrapClassName?: string;
};

export function SelectField({ label, name, options, errors, placeholder = "-- Select --", required, hint, wrapClassName, className, ...rest }: SelectProps) {
  const saved = useContext(DraftFieldsContext)?.fields[name];
  const error = errors?.[name];
  return (
    <Wrap label={label} name={name} required={required} error={error} hint={hint} className={wrapClassName}>
      <select id={name} name={name} required={required} aria-invalid={!!error || undefined} className={cn(control, className)} {...rest} defaultValue={rest.value === undefined ? (rest.disabled ? rest.defaultValue : saved ?? rest.defaultValue) : undefined}>
        <option value="">{placeholder}</option>
        {options.map((o) => {
          const v = typeof o === "string" ? { value: o, label: o } : o;
          return (
            <option key={v.value} value={v.value}>
              {v.label}
            </option>
          );
        })}
      </select>
    </Wrap>
  );
}

export function RadioField({ label, name, options, errors, required, defaultValue }: { label: string; name: string; options: readonly string[]; errors?: FieldErrors; required?: boolean; defaultValue?: string }) {
  const saved = useContext(DraftFieldsContext)?.fields[name] ?? defaultValue;
  const error = errors?.[name];
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium leading-none">
        {label}
        {required && <span className="text-destructive">*</span>}
      </legend>
      <div className="flex flex-wrap gap-2 pt-1">
        {options.map((o) => (
          <label key={o} className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border bg-card px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
            <input type="radio" name={name} value={o} required={required} defaultChecked={saved === o} className="accent-primary" />
            {o}
          </label>
        ))}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </fieldset>
  );
}

type AreaProps = ComponentProps<"textarea"> & { label: string; name: string; errors?: FieldErrors; hint?: ReactNode; wrapClassName?: string };

export function TextAreaField({ label, name, errors, hint, required, wrapClassName, className, ...rest }: AreaProps) {
  const saved = useContext(DraftFieldsContext)?.fields[name];
  const error = errors?.[name];
  return (
    <Wrap label={label} name={name} required={required} error={error} hint={hint} className={wrapClassName}>
      <textarea
        id={name}
        name={name}
        required={required}
        rows={4}
        aria-invalid={!!error || undefined}
        className={cn(control, "h-auto min-h-24 resize-y py-2", className)}
        {...rest}
        defaultValue={rest.value === undefined ? (rest.disabled ? rest.defaultValue : saved ?? rest.defaultValue) : undefined}
      />
    </Wrap>
  );
}

/** A short list of buttons (Yes / No) that behave as a radio group. */
export function ChoiceButtons({ label, name, options, errors, required, defaultValue, onChange }: { label: string; name: string; options: readonly string[]; errors?: FieldErrors; required?: boolean; defaultValue?: string; onChange?: (v: string) => void }) {
  const saved = useContext(DraftFieldsContext)?.fields[name] ?? defaultValue;
  const error = errors?.[name];
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium leading-none">
        {label}
        {required && <span className="text-destructive">*</span>}
      </legend>
      <div className="flex flex-wrap gap-2 pt-1">
        {options.map((o) => (
          <label key={o} className="relative flex h-10 min-w-16 cursor-pointer items-center justify-center rounded-lg border bg-card px-4 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:checked]:font-medium has-[:checked]:text-primary has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
            <input type="radio" name={name} value={o} required={required} defaultChecked={saved === o} onChange={() => onChange?.(o)} className="absolute inset-0 cursor-pointer opacity-0" />
            {o}
          </label>
        ))}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </fieldset>
  );
}

/** Multi-select shown as removable chips; submits a comma-separated list in one hidden field. */
export function ChipsField({ label, name, options, errors, hint }: { label: string; name: string; options: readonly string[]; errors?: FieldErrors; hint?: ReactNode }) {
  const saved = useContext(DraftFieldsContext)?.fields[name];
  const [picked, setPicked] = useState<string[]>(() => saved?.split(",").filter((value) => options.includes(value)) ?? []);
  const error = errors?.[name];
  const left = options.filter((o) => !picked.includes(o));
  return (
    <Wrap label={label} name={name} error={error} hint={hint}>
      <input type="hidden" name={name} value={picked.join(",")} />
      <div className={cn("flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-input bg-card p-1.5", error && "border-destructive")}>
        {picked.map((p) => (
          <span key={p} className="inline-flex items-center gap-1 rounded-full border bg-primary/5 py-0.5 pl-1.5 pr-2.5 text-sm">
            <button type="button" data-draft-change aria-label={`Remove ${p}`} onClick={() => setPicked(picked.filter((x) => x !== p))} className="grid size-4 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="size-3" />
            </button>
            {p}
          </span>
        ))}
        {left.length > 0 && (
          <select
            id={name}
            aria-label={`Add to ${label}`}
            value=""
            onChange={(e) => e.target.value && setPicked([...picked, e.target.value])}
            className="h-7 min-w-32 flex-1 bg-transparent px-1 text-sm text-muted-foreground outline-none"
          >
            <option value="">{picked.length ? "Add another…" : label}</option>
            {left.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        )}
      </div>
    </Wrap>
  );
}

const ACCEPT = "image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf";
const MAX = 2 * 1024 * 1024;

/** Rejects files over 2 MB in the browser, before anything is uploaded. */
function checkSize(input: HTMLInputElement) {
  const f = input.files?.[0];
  const tooBig = !!f && f.size > MAX;
  input.setCustomValidity(tooBig ? "The file is larger than 2 MB" : "");
  if (tooBig) input.reportValidity();
  return f && !tooBig ? f : undefined;
}

/** Plain file picker ("Choose File · No file chosen"), as on the bank and education steps. */
export function FileField({ label, name, errors, required, hint = "Allowed file types: JPG, JPEG, PNG, PDF (max size: 2 MB)", wrapClassName }: { label: string; name: string; errors?: FieldErrors; required?: boolean; hint?: ReactNode; wrapClassName?: string }) {
  const draft = useContext(DraftFieldsContext);
  const saved = draft?.files[name];
  const error = errors?.[name];
  const { file, url, pick } = useFilePreview();
  return (
    <Wrap label={label} name={name} required={required} error={error} hint={hint} className={wrapClassName}>
      <div className="flex items-center gap-3">
        <input
          id={name}
          name={name}
          type="file"
          accept={ACCEPT}
          required={required && !saved}
          data-saved-file={saved}
          aria-invalid={!!error || undefined}
          onChange={(e) => pick(checkSize(e.currentTarget))}
          className={cn(control, "cursor-pointer p-0 pr-2.5 file:mr-3 file:h-full file:cursor-pointer file:border-0 file:border-r file:border-input file:bg-muted file:px-3 file:text-sm file:text-foreground")}
        />
        <ViewFileButton file={file} url={url} label={label} className="shrink-0" />
      </div>
      {saved && <SavedFile name={saved} remove={() => { pick(undefined); draft.removeFile(name); }} />}
      {draft && !saved && file && <button type="button" className="text-xs text-primary underline" onClick={() => { pick(undefined); draft.removeFile(name); }}>Remove file</button>}
    </Wrap>
  );
}

/** Dashed "Choose an image" box with a preview, as on the documents step. */
export function UploadBox({ label, name, errors, required }: { label: string; name: string; errors?: FieldErrors; required?: boolean }) {
  const draft = useContext(DraftFieldsContext);
  const saved = draft?.files[name];
  const { file, url, pick } = useFilePreview();
  const error = errors?.[name];
  const isImage = !!file && file.type.startsWith("image/");
  return (
    <Wrap label={label} name={name} required={required} error={error}>
      <label
        className={cn(
          "relative flex aspect-[16/9] cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border-2 border-dashed bg-muted/40 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:bg-primary/5 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
          error && "border-destructive",
        )}
      >
        {isImage && url ? (
          // eslint-disable-next-line @next/next/no-img-element -- local blob preview, never uploaded anywhere else
          <img src={url} alt="" className="absolute inset-0 size-full object-contain" />
        ) : file ? (
          <>
            <FileText className="size-6" />
            <span className="max-w-[90%] truncate">{file.name}</span>
          </>
        ) : (
          <>
            <ImagePlus className="size-6" />
            <span>Choose an image</span>
          </>
        )}
        <input
          id={name}
          name={name}
          type="file"
          accept={ACCEPT}
          required={required && !saved}
          data-saved-file={saved}
          aria-invalid={!!error || undefined}
          onChange={(e) => pick(checkSize(e.currentTarget))}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      <ViewFileButton file={file} url={url} label={label} />
      {saved && <SavedFile name={saved} remove={() => { pick(undefined); draft.removeFile(name); }} />}
      {draft && !saved && file && <button type="button" className="text-xs text-primary underline" onClick={() => { pick(undefined); draft.removeFile(name); }}>Remove file</button>}
    </Wrap>
  );
}

function SavedFile({ name, remove }: { name: string; remove: () => void }) {
  return <p className="flex flex-wrap items-center gap-2 break-all text-xs text-muted-foreground">
    Saved file · {name}
    <button type="button" onClick={remove} className="text-primary underline">Remove file</button>
  </p>;
}

/**
 * Checks the native constraints of every field inside `root`; shows the browser's message on the first
 * invalid one and returns false. Disabled fields are skipped.
 */
export function validateWithin(root: HTMLElement | null): boolean {
  if (!root) return true;
  const fields = root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea");
  for (const f of fields) {
    if (f.disabled || f.type === "hidden") continue;
    if (!f.checkValidity()) {
      f.reportValidity();
      return false;
    }
  }
  return true;
}
