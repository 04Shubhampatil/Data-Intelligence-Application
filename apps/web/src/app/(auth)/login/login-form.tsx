"use client";

import { useActionState, useState, type ComponentProps, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, LockKeyhole, LogIn, UserRound } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { loginAction } from "../actions";

type FieldProps = ComponentProps<"input"> & { label: string; name: string; icon: ReactNode; errors?: string[]; trailing?: ReactNode };

function LoginField({ label, name, icon, errors, trailing, className, ...input }: FieldProps) {
  const errorId = errors?.length ? `${name}-error` : undefined;
  return (
    <div className="space-y-2.5">
      <label htmlFor={name} className="flex items-center gap-3 text-[15px] font-semibold text-brand-navy">
        <span className="text-brand-navy/80 [&_svg]:size-5">{icon}</span>
        {label}
      </label>
      <div className="relative">
        <input
          id={name}
          name={name}
          aria-invalid={!!errorId}
          aria-describedby={errorId}
          className={cn(
            "h-12 w-full rounded-full border border-slate-200 bg-white px-5 text-[15px] text-foreground shadow-sm outline-none transition placeholder:text-slate-400",
            "focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15",
            "aria-invalid:border-destructive aria-invalid:ring-destructive/15",
            trailing && "pr-14",
            className,
          )}
          {...input}
        />
        {trailing}
      </div>
      {errorId && (
        <p id={errorId} className="pl-5 text-xs text-destructive">
          {errors![0]}
        </p>
      )}
    </div>
  );
}

export function LoginForm({ callbackUrl, reset, ended }: { callbackUrl?: string; reset?: boolean; ended?: boolean }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const [showPassword, setShowPassword] = useState(false);
  const toggleLabel = showPassword ? "Hide password" : "Show password";

  return (
    <form action={action} className="space-y-6" noValidate>
      {reset && !state && (
        <Alert className="border-success/30 bg-success/5 text-success">
          <CheckCircle2 />
          <AlertDescription className="text-success">Password updated. Sign in with your new password.</AlertDescription>
        </Alert>
      )}
      {ended && !state && (
        <Alert>
          <AlertCircle />
          <AlertDescription>Your session has ended. Please sign in again.</AlertDescription>
        </Alert>
      )}
      {state?.error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      <input type="hidden" name="callbackUrl" value={callbackUrl ?? "/"} />
      <LoginField
        label="Username"
        name="username"
        type="text"
        icon={<UserRound />}
        placeholder="Enter your username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        autoFocus
        defaultValue={state?.username}
        errors={state?.fieldErrors?.username}
      />
      <LoginField
        label="Password"
        name="password"
        type={showPassword ? "text" : "password"}
        icon={<LockKeyhole />}
        placeholder="Enter your password"
        autoComplete="current-password"
        required
        errors={state?.fieldErrors?.password}
        trailing={
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={toggleLabel}
            aria-pressed={showPassword}
            className="group absolute inset-y-1 right-1 grid w-11 place-items-center rounded-full bg-slate-50 text-slate-500 transition hover:bg-slate-100 hover:text-brand-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {showPassword ? <Eye className="size-5" /> : <EyeOff className="size-5" />}
            <span
              role="tooltip"
              className="pointer-events-none absolute bottom-full right-0 mb-2.5 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg transition group-hover:opacity-100 group-focus-visible:opacity-100 after:absolute after:right-4 after:top-full after:border-[6px] after:border-transparent after:border-t-slate-900"
            >
              {toggleLabel}
            </span>
          </button>
        }
      />

      <Button
        type="submit"
        size="lg"
        className="mt-2 h-14 w-full rounded-full bg-gradient-to-r from-[#1d4ed8] to-[#2563eb] text-base font-semibold shadow-lg shadow-blue-600/25 hover:from-[#1e40af] hover:to-[#1d4ed8] [&_svg]:size-5"
        disabled={pending}
      >
        {pending ? <Loader2 className="animate-spin" /> : <LogIn />}
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
