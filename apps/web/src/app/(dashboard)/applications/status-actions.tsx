import { Check, RotateCcw, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ApplicationStatus } from "@/lib/jobs";
import { setApplicationStatusAction } from "./actions";

function Move({ id, to, children, variant = "outline" }: { id: string; to: ApplicationStatus; children: React.ReactNode; variant?: "default" | "outline" }) {
  return (
    <form action={setApplicationStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={to} />
      <Button size="sm" variant={variant} type="submit">{children}</Button>
    </form>
  );
}

/** The moves that make sense from each stage. Rejecting takes an optional reason. */
export function StatusActions({ id, status }: { id: string; status: ApplicationStatus }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {status === "PENDING" && <Move id={id} to="SHORTLISTED"><Star /> Shortlist</Move>}
      {(status === "PENDING" || status === "SHORTLISTED") && <Move id={id} to="SELECTED" variant="default"><Check /> Select</Move>}
      {status !== "REJECTED" && (
        <form action={setApplicationStatusAction} className="flex gap-2">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value="REJECTED" />
          <input name="note" placeholder="Reason (optional)" aria-label="Reason for rejecting" maxLength={300} className="h-8 w-36 rounded-lg border bg-card px-2 text-xs" />
          <Button size="sm" variant="outline" type="submit"><X /> Reject</Button>
        </form>
      )}
      {status !== "PENDING" && <Move id={id} to="PENDING"><RotateCcw /> Move back to new</Move>}
    </div>
  );
}
