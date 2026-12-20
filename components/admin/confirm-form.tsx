"use client";

import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/** Irreversible or money-related admin actions go through an explicit confirmation dialog. */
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
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant={triggerVariant} size="sm">{trigger}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form action={action} className="grid gap-4">
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          {children}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">{cancelLabel}</AlertDialogCancel>
            <Button type="submit" variant={destructive ? "destructive" : "default"}>{confirmLabel}</Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
