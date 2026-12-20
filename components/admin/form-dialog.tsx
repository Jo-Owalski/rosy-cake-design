"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

type Variant = "outline" | "default" | "secondary" | "ghost";
const PENDING = "rcd-pending-form";

/**
 * Admin create/edit form in a modal. Short forms use a centred Dialog; long editors use a
 * right-side Sheet. The form inside still posts to its server action (runAdmin), which
 * redirects back with ?msg= or ?error=: on ?msg= the modal closes (FlashToast shows the
 * toast); on ?error= it stays open and repeats the error inside the modal.
 */
export function FormDialog({ trigger, title, description, kind = "dialog", triggerVariant = "outline", triggerSize = "sm", defaultOpen = false, children }: {
  trigger: React.ReactNode;
  title: string;
  description?: string;
  kind?: "dialog" | "sheet";
  triggerVariant?: Variant;
  triggerSize?: "sm" | "default";
  /** Open on first render (e.g. a multi-step form whose step 2 arrives via the URL). */
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [error, setError] = useState<string | null>(null);
  const params = useSearchParams();
  const msg = params.get("msg");
  const err = params.get("error");

  // The redirect after a submit can remount this component (Suspense), losing its state, so the
  // submitted modal is remembered for one round trip in sessionStorage.
  const key = `${PENDING}:${title}`;
  useEffect(() => {
    const pending = sessionStorage.getItem(PENDING) === key;
    if (!open && !pending) return;
    if (pending && (msg || err)) sessionStorage.removeItem(PENDING);
    // Syncing with the server action's redirect result (an external system), not derived render state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (msg) { setOpen(false); setError(null); }
    else if (err) { setOpen(true); setError(err); }
  }, [msg, err, open, key]);
  const remember = () => sessionStorage.setItem(PENDING, key);

  const onOpenChange = (next: boolean) => { setOpen(next); if (!next) setError(null); };
  const button = <Button type="button" variant={triggerVariant} size={triggerSize}>{trigger}</Button>;
  const alert = error ? <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null;

  if (kind === "sheet")
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>{button}</SheetTrigger>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-2xl" onSubmitCapture={remember}>
          <SheetHeader className="border-b border-line">
            <SheetTitle className="font-display text-2xl">{title}</SheetTitle>
            {description ? <SheetDescription>{description}</SheetDescription> : <SheetDescription className="sr-only">{title}</SheetDescription>}
          </SheetHeader>
          <div className="grid gap-4 p-4">{alert}{children}</div>
        </SheetContent>
      </Sheet>
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{button}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" onSubmitCapture={remember}>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
        </DialogHeader>
        {alert}
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Sticky Save/Cancel row for long forms inside a Sheet. */
export function StickyFormFooter({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-2 border-t border-line bg-background/95 px-4 py-3 backdrop-blur md:col-span-2">{children}</div>;
}
