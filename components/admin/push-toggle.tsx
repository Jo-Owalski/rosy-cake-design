"use client";

import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pushKeyAction, subscribePushAction, testPushAction, unsubscribePushAction } from "@/app/[lang]/admin/_actions/push";

type Labels = { on: string; off: string; enabled: string; unsupported: string; iosHint: string; denied: string; test: string; testSent: string; working: string };
type State = "loading" | "unsupported" | "denied" | "off" | "on";

/** Base64url public key → bytes, as PushManager.subscribe expects. */
function keyBytes(base64url: string) {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** "Notifications on this device" for the admin app: new orders and new requests. */
export function PushToggle({ labels }: { labels: Labels }) {
  const [state, setState] = useState<State>("loading");
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported" as State;
      if (Notification.permission === "denied") return "denied" as State;
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      return (sub ? "on" : "off") as State;
    })().then((s) => !cancelled && setState(s)).catch(() => !cancelled && setState("unsupported"));
    return () => {
      cancelled = true;
    };
  }, []);

  const enable = () => start(async () => {
    setNote(null);
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
    const key = await pushKeyAction();
    if (!key.ok || !key.publicKey) return setNote(key.ok ? null : key.error);
    const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
    await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key.publicKey) });
    const saved = await subscribePushAction(sub.toJSON(), navigator.userAgent);
    if (!saved.ok) {
      await sub.unsubscribe();
      return setNote(saved.error);
    }
    setState("on");
  });

  const disable = () => start(async () => {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await unsubscribePushAction(sub.endpoint);
      await sub.unsubscribe();
    }
    setState("off");
  });

  const test = () => start(async () => {
    const r = await testPushAction();
    setNote(r.ok ? labels.testSent : r.error);
  });

  if (state === "loading") return null;
  return (
    <div className="grid gap-2 text-sm">
      {state === "unsupported" && <p className="text-muted-foreground">{labels.unsupported} {labels.iosHint}</p>}
      {state === "denied" && <p className="text-muted-foreground">{labels.denied}</p>}
      {state === "off" && <div><Button type="button" size="sm" onClick={enable} disabled={pending}><Bell className="size-4" aria-hidden />{pending ? labels.working : labels.on}</Button></div>}
      {state === "on" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-rose-deep">{labels.enabled}</span>
          <Button type="button" size="sm" variant="outline" onClick={test} disabled={pending}>{labels.test}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={disable} disabled={pending}><BellOff className="size-4" aria-hidden />{labels.off}</Button>
        </div>
      )}
      {note && <p className="text-xs text-muted-foreground" role="status">{note}</p>}
    </div>
  );
}
