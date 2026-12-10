import Link from "next/link";
import { Eye, RotateCcw, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ApplicationStatus } from "@/lib/jobs";
import { cn } from "@/lib/utils";
import { setApplicationStatusAction } from "./actions";
import { DecisionButton, ShortlistButton } from "./hr-controls";

function Move({ id, to, children, variant = "outline" }: { id: string; to: ApplicationStatus; children: React.ReactNode; variant?: "default" | "outline" }) {
  return (
    <form action={setApplicationStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={to} />
      <Button size="sm" variant={variant} type="submit">{children}</Button>
    </form>
  );
}

/** Every button and form in the action cell fills its column. */
const FULL = "[&_button]:h-9 [&_button]:w-full [&_button]:rounded-lg [&_a]:h-9 [&_a]:w-full [&_a]:rounded-lg [&_form]:w-full";

/** The moves that make sense from each stage. Rejecting takes an optional reason. */
/** `onDetail`: already on the application page, so HR gets no "Start review" link back to it. */
/** `canSelect`: false once another candidate has been selected for the same vacancy. */
export function StatusActions({ id, status, hr = false, onDetail = false, canSelect = true }: { id: string; status: ApplicationStatus; hr?: boolean; onDetail?: boolean; canSelect?: boolean }) {
  const pendingReview = status === "PENDING" || status === "UNDER_REVIEW" || status === "SHORTLISTED";
  const selectable = pendingReview && canSelect;
  if (hr && !pendingReview) return null;
  const canShortlist = status === "PENDING" || status === "UNDER_REVIEW";

  if (hr) {
    return (
      <div className={cn("grid grid-cols-2 gap-2 whitespace-nowrap", FULL)}>
        {!onDetail && (
          <Button size="sm" variant="outline" asChild className={canShortlist ? "" : "col-span-2"}>
            <Link href={`/applications/${id}`}><Eye /> Start review</Link>
          </Button>
        )}
        {canShortlist && <div className={onDetail ? "col-span-2" : ""}><ShortlistButton id={id} /></div>}
        {selectable && <div className="col-span-2"><DecisionButton id={id} status="SELECTED" /></div>}
        {status !== "REJECTED" && <div className="col-span-2"><DecisionButton id={id} status="REJECTED" /></div>}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-2 whitespace-nowrap", FULL)}>
      {!hr && status === "PENDING" && <Move id={id} to="UNDER_REVIEW"><Eye /> Start review</Move>}
      {(status === "PENDING" || status === "UNDER_REVIEW") && (hr ? <ShortlistButton id={id} /> : <Move id={id} to="SHORTLISTED"><Star /> Shortlist</Move>)}
      {selectable && <DecisionButton id={id} status="SELECTED" />}
      {status !== "REJECTED" && <DecisionButton id={id} status="REJECTED" />}
      {!hr && status !== "PENDING" && <Move id={id} to="PENDING"><RotateCcw /> Move back to new</Move>}
    </div>
  );
}
