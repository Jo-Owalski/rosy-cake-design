"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { forgetValues, markField, rememberValues, restoreValues } from "./field-errors";

/** Turns ?msg= / ?error= from server-action redirects into toasts, then cleans the URL. */
export function FlashToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  // Keep what was typed in any admin form, so a refused save comes back with the owner's input.
  useEffect(() => {
    const onSubmit = (e: SubmitEvent) => { if (e.target instanceof HTMLFormElement) rememberValues(e.target); };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, []);
  // On ?error=: put the values back in the form shown again (reopened modal, else the page) and,
  // with ?field=, show the message under that field.
  useEffect(() => {
    const error = params.get("error");
    if (params.get("msg")) forgetValues();
    if (!error) return;
    const field = params.get("field");
    // Not cancelled on cleanup: the URL is cleaned right away, but the form must still be refilled.
    window.setTimeout(() => {
      const root = document.querySelector<HTMLElement>('[role="dialog"][data-state="open"]') ?? document.querySelector("main") ?? document.body;
      restoreValues(root);
      if (field) markField(root, field, error);
    }, 200);
  }, [params]);
  useEffect(() => {
    const msg = params.get("msg");
    const error = params.get("error");
    if (!msg && !error) return;
    if (error) toast.error(error);
    else if (msg) toast.success(msg);
    const next = new URLSearchParams(params.toString());
    next.delete("msg");
    next.delete("error");
    next.delete("field");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router]);
  return null;
}
