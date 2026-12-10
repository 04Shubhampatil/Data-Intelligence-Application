"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { Check, Star, X } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { assignHrAction, decideJobApplicationAction, type HrActionState } from "./hr-actions";

type Assignee = { id: string; name: string | null; username: string };

export function ShortlistButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(decideJobApplicationAction, undefined);
  useEffect(() => {
    if (state?.error) toast.error(state.error);
    else if (state?.message) toast.success(state.message);
  }, [state]);

  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value="SHORTLISTED" />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        <Star /> {pending ? "Shortlisting…" : "Shortlist"}
      </Button>
    </form>
  );
}

export function DecisionButton({ id, status }: { id: string; status: "SELECTED" | "REJECTED" }) {
  const rejecting = status === "REJECTED";
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (prev: HrActionState, data: FormData) => {
    const result = await decideJobApplicationAction(prev, data);
    if (result?.message) {
      toast.success(result.message);
      setOpen(false);
    }
    return result;
  }, undefined);
  const reasonId = useId();

  return (
    <AlertDialog open={open} onOpenChange={(value) => { if (!pending) setOpen(value); }}>
      <AlertDialogTrigger asChild>
        <Button type="button" size="sm" variant={rejecting ? "outline" : "default"}>
          {rejecting ? <X /> : <Check />} {rejecting ? "Reject candidate" : "Select candidate"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="w-[calc(100%-2rem)]">
        <AlertDialogHeader>
          <AlertDialogTitle>{rejecting ? "Reject this candidate?" : "Select this candidate?"}</AlertDialogTitle>
          <AlertDialogDescription>The decision will appear in the application history.</AlertDialogDescription>
        </AlertDialogHeader>
        <form action={action} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value={status} />
          {rejecting && <div className="space-y-1">
            <label htmlFor={reasonId} className="text-sm font-medium">Rejection reason (optional)</label>
            <textarea id={reasonId} name="note" maxLength={300} rows={3} className="w-full rounded-md border bg-background p-2 text-sm" />
          </div>}
          {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <Button type="submit" disabled={pending} variant={rejecting ? "destructive" : "default"}>
              {pending ? "Saving…" : rejecting ? "Confirm rejection" : "Confirm selection"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function HrAssignmentForm({ id, type, assigned, users }: { id: string; type: "draft" | "submitted"; assigned: Assignee | null; users: Assignee[] }) {
  const inputId = useId();
  const [state, action, pending] = useActionState(assignHrAction, undefined);
  const missing = assigned && !users.some((user) => user.id === assigned.id);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="type" value={type} />
      <label htmlFor={inputId} className="block text-sm font-medium">Assigned HR user</label>
      <div className="flex flex-wrap items-center gap-2">
        <select key={assigned?.id} id={inputId} name="hrId" defaultValue={assigned?.id ?? ""} className="h-9 min-w-48 rounded-lg border border-input bg-card px-2.5 text-sm shadow-2xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50">
          <option value="">Unassigned</option>
          {missing && <option value={assigned.id} disabled>{assigned.name ?? assigned.username} (review access unavailable)</option>}
          {users.map((user) => <option key={user.id} value={user.id}>{user.name ? user.name + " (" + user.username + ")" : user.username}</option>)}
        </select>
        <Button type="submit" className="h-9" disabled={pending || (!assigned && !users.length)}>{pending ? "Saving…" : "Save assignment"}</Button>
      </div>
      {!users.length && <p className="text-xs text-muted-foreground">No active HR reviewer is available for assignment.</p>}
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.message && <p role="status" className="text-sm text-muted-foreground">{state.message}</p>}
    </form>
  );
}
