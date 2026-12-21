"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/admin/fields";

/**
 * Irreversible or money-related admin actions go through an explicit confirmation dialog.
 * - The confirm button is disabled while the action runs (no double submit).
 * - The dialog closes when the action reports success (?msg=), so it is not confirmed again by
 *   mistake; on ?error= it stays open with the owner's input.
 * - Each opening carries a fresh "attempt" id: the server uses it as the idempotency key, so a
 *   repeated submit of the same dialog never repeats a refund at the provider.
 */
export function ConfirmForm({ action, trigger, title, description, confirmLabel, cancelLabel = "Cancel", children, destructive, triggerVariant = "outline" }: {
  action: (form: FormData) => void | Promise<void>;
  trigger: string;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  children?: React.ReactNode;
  destructive?: boolean;
  triggerVariant?: "outline" | "destructive" | "default" | "secondary" | "ghost";
}) {
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState("");
  const submitted = useRef(false);
  const params = useSearchParams();
  const msg = params.get("msg");
  useEffect(() => {
    // Syncing with the server action's redirect result (an external system).
    if (msg && submitted.current) {
      submitted.current = false;
      setOpen(false);
    }
  }, [msg]);
  const onOpenChange = (next: boolean) => {
    if (next) setAttempt(crypto.randomUUID());
    setOpen(next);
  };
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant={triggerVariant} size="sm">{trigger}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form action={action} onSubmit={() => (submitted.current = true)} className="grid gap-4">
          <input type="hidden" name="attempt" value={attempt} />
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          {children}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">{cancelLabel}</AlertDialogCancel>
            <SubmitButton variant={destructive ? "destructive" : "default"}>{confirmLabel}</SubmitButton>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
