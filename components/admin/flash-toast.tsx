"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

/** Turns ?msg= / ?error= from server-action redirects into toasts, then cleans the URL. */
export function FlashToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const msg = params.get("msg");
    const error = params.get("error");
    if (!msg && !error) return;
    if (error) toast.error(error);
    else if (msg) toast.success(msg);
    const next = new URLSearchParams(params.toString());
    next.delete("msg");
    next.delete("error");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router]);
  return null;
}
