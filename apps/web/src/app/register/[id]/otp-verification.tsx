"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TextField } from "@/components/forms/onboarding-fields";
import { resendCandidateOtpAction, verifyCandidateOtpAction } from "./otp-actions";

export function OtpVerification({ registrationId, mobile }: { registrationId: string; mobile: string }) {
  const router = useRouter();
  const [verification, verify, verifying] = useActionState(verifyCandidateOtpAction, undefined);
  const [resend, resendOtp, resending] = useActionState(resendCandidateOtpAction, undefined);

  useEffect(() => {
    if (verification?.ok) router.refresh();
  }, [router, verification?.ok]);

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-5" /> Verify your mobile number</CardTitle>
        <CardDescription>Enter the OTP for the mobile number ending in {mobile.slice(-4)} to continue with this application.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {verification?.error && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>{verification.error}</AlertDescription>
          </Alert>
        )}
        {resend?.message && (
          <Alert className="border-success/30 bg-success/5 text-success">
            <CheckCircle2 />
            <AlertDescription>{resend.message}</AlertDescription>
          </Alert>
        )}
        {resend?.error && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>{resend.error}</AlertDescription>
          </Alert>
        )}
        <form action={verify} className="space-y-4">
          <input type="hidden" name="registrationId" value={registrationId} />
          <TextField
            label="One-time password"
            name="otp"
            required
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            title="4-digit OTP"
            placeholder="Enter 4-digit OTP"
          />
          <Button type="submit" className="w-full" disabled={verifying}>
            {verifying && <Loader2 className="animate-spin" />}
            Verify and continue
          </Button>
        </form>
        <form action={resendOtp}>
          <input type="hidden" name="registrationId" value={registrationId} />
          <Button type="submit" variant="outline" className="w-full" disabled={resending}>
            {resending && <Loader2 className="animate-spin" />}
            Resend OTP
          </Button>
        </form>
        <p className="text-center text-xs text-muted-foreground">Testing OTP: <strong className="font-mono">1234</strong></p>
      </CardContent>
    </Card>
  );
}
