"use client";

import { useActionState, useState } from "react";
import { ArrowRight, BadgeCheck, BriefcaseBusiness, FileClock, Loader2, LockKeyhole, MessageSquareText, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { sendLoginOtp, verifyLoginOtp } from "../actions";

const BENEFITS = [
  { icon: BriefcaseBusiness, title: "Browse open positions", text: "Openings in every district, updated as posts are filled." },
  { icon: FileClock, title: "Save and continue later", text: "Your form is saved as you type. Pick up where you left off." },
  { icon: BadgeCheck, title: "Track every application", text: "See when you are shortlisted, selected or need to act." },
];

function Step({ n, label, state }: { n: number; label: string; state: "done" | "current" | "next" }) {
  return (
    <div className="flex items-center gap-2">
      <span className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors",
        state === "next" ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground",
      )}>
        {state === "done" ? <BadgeCheck className="size-4" /> : n}
      </span>
      <span className={cn("text-sm font-medium", state === "next" ? "text-muted-foreground" : "text-foreground")}>{label}</span>
    </div>
  );
}

/**
 * Candidate sign-in by mobile OTP. Without `registrationId` anyone may sign in (the first code creates the account);
 * with it, the code goes to the mobile on that staff-generated application link.
 */
export function CandidateLoginForm({ registrationId, openPositions }: { registrationId?: string; openPositions?: number }) {
  const [sent, send, sending] = useActionState(sendLoginOtp, undefined);
  const [verified, verify, verifying] = useActionState(verifyLoginOtp, undefined);
  const [editing, setEditing] = useState(false);
  const otpStep = !!sent?.sent && !editing;
  const error = sent?.error ?? verified?.error;

  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl border bg-card shadow-sm lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-navy via-brand-navy to-primary p-10 text-primary-foreground lg:flex lg:flex-col">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-white/10 blur-2xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 size-80 rounded-full bg-primary/40 blur-3xl" />
        <p className="relative text-xs font-semibold uppercase tracking-[0.18em] text-white/70">Candidate portal</p>
        <h2 className="relative mt-3 text-3xl font-bold leading-tight">
          {registrationId ? "Complete your application" : "Your next job starts here"}
        </h2>
        <p className="relative mt-3 max-w-sm text-sm text-white/80">
          {registrationId
            ? "Verify your mobile number to open the application form the recruitment office prepared for you."
            : "One sign-in for browsing jobs, applying and following every application to the end."}
        </p>
        <ul className="relative mt-8 space-y-5">
          {BENEFITS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/15"><Icon className="size-4.5" /></span>
              <span>
                <span className="block text-sm font-semibold">{title}</span>
                <span className="block text-xs text-white/75">{text}</span>
              </span>
            </li>
          ))}
        </ul>
        {openPositions ? (
          <div className="relative mt-auto pt-10">
            <div className="inline-flex items-baseline gap-2 rounded-xl bg-white/10 px-4 py-3 backdrop-blur-sm">
              <span className="text-3xl font-bold tabular-nums">{openPositions.toLocaleString("en-IN")}</span>
              <span className="text-sm text-white/80">positions open right now</span>
            </div>
          </div>
        ) : null}
      </aside>

      <div className="flex flex-col justify-center p-6 sm:p-10">
        <span className="mb-5 grid size-12 place-items-center rounded-xl bg-primary/10 text-primary">
          {otpStep ? <MessageSquareText className="size-6" /> : <Smartphone className="size-6" />}
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-brand-navy">
          {otpStep ? "Enter the code" : registrationId ? "Verify your mobile number" : "Sign in or create an account"}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {otpStep
            ? sent?.mobile ? <>We sent a one-time password to <strong className="text-foreground">+91 {sent.mobile.slice(0, 5)} {sent.mobile.slice(5)}</strong>.</> : "We sent a one-time password to the mobile number on your application."
            : registrationId ? "We'll send a one-time password to the mobile number on your application."
            : "Enter your mobile number. New here? The same step creates your account."}
        </p>

        <div className="mt-6 flex items-center gap-3">
          <Step n={1} label="Mobile number" state={otpStep ? "done" : "current"} />
          <span className="h-px flex-1 bg-border" />
          <Step n={2} label="Verify OTP" state={otpStep ? "current" : "next"} />
        </div>

        {otpStep && sent?.message && sent.message !== "An OTP has been sent to this mobile number." && (
          <p role="status" className="mt-5 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-primary">{sent.message}</p>
        )}
        {error && <p role="alert" className="mt-5 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}

        <form action={(fd) => { setEditing(false); send(fd); }} className={cn("mt-6 space-y-4", otpStep && "hidden")}>
          {registrationId ? (
            <input type="hidden" name="registrationId" value={registrationId} />
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="mobile">Mobile number</Label>
              <div className="flex h-12 overflow-hidden rounded-lg border bg-background focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/20">
                <span className="flex items-center border-r bg-muted/60 px-3 text-sm font-medium text-muted-foreground">+91</span>
                <input
                  id="mobile" name="mobile" required inputMode="numeric" autoComplete="tel-national" pattern="[6-9][0-9]{9}" maxLength={10}
                  defaultValue={sent?.mobile} placeholder="98765 43210" title="10-digit mobile number starting with 6, 7, 8 or 9"
                  className="min-w-0 flex-1 bg-transparent px-3 text-base tracking-wide outline-none placeholder:text-muted-foreground/60"
                />
              </div>
            </div>
          )}
          <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={sending}>
            {sending ? <><Loader2 className="animate-spin" /> Sending OTP…</> : <>Send OTP <ArrowRight /></>}
          </Button>
        </form>

        {otpStep && (
          <form action={verify} className="mt-6 space-y-4">
            {registrationId ? <input type="hidden" name="registrationId" value={registrationId} /> : <input type="hidden" name="mobile" value={sent.mobile} />}
            <div className="space-y-1.5">
              <Label htmlFor="otp">One-time password</Label>
              <Input
                id="otp" name="otp" required autoFocus autoComplete="one-time-code" inputMode="numeric" minLength={4} maxLength={6} pattern="[0-9]{4,6}"
                placeholder="• • • •" className="h-14 text-center font-mono text-2xl font-semibold tracking-[0.5em]"
              />
            </div>
            <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={verifying || sending}>
              {verifying ? <><Loader2 className="animate-spin" /> Verifying…</> : <>Verify and continue <ArrowRight /></>}
            </Button>
          </form>
        )}

        {otpStep && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            {!registrationId
              ? <button type="button" onClick={() => setEditing(true)} className="font-medium text-primary hover:underline">Change number</button>
              : <span />}
            <form action={send}>
              {registrationId ? <input type="hidden" name="registrationId" value={registrationId} /> : <input type="hidden" name="mobile" value={sent?.mobile} />}
              <button type="submit" disabled={sending} className="font-medium text-muted-foreground hover:text-foreground hover:underline disabled:opacity-50">
                {sending ? "Sending…" : "Resend code"}
              </button>
            </form>
          </div>
        )}

        <p className="mt-8 flex items-start gap-2 border-t pt-5 text-xs text-muted-foreground">
          <LockKeyhole className="mt-px size-3.5 shrink-0" />
          The code is valid for 5 minutes. Never share it with anyone. Office staff will never ask you for it.
        </p>
      </div>
    </div>
  );
}
