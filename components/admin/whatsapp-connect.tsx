"use client";

import Script from "next/script";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

/**
 * "Connect WhatsApp": Meta Embedded Signup (v4) with WhatsApp Business app onboarding (coexistence).
 * Meta's own JS SDK is loaded from connect.facebook.net on this admin page only (no npm package).
 * The popup returns a one-time code (5 min) that only the server exchanges; the session-info
 * message gives the account ids. Values from the popup are untrusted: the server validates them.
 */
type FBLoginResponse = { authResponse?: { code?: string } | null; status?: string };
type FBApi = {
  init(opts: { appId: string; autoLogAppEvents: boolean; xfbml: boolean; version: string }): void;
  login(cb: (r: FBLoginResponse) => void, opts: Record<string, unknown>): void;
};
declare global {
  interface Window {
    FB?: FBApi;
  }
}

type Session = { event: string; wabaId: string; phoneNumberId: string };

export type WhatsAppConnectLabels = { connect: string; connecting: string; cancelled: string; failed: string; loading: string };

export function isMetaOrigin(origin: string) {
  try {
    const host = new URL(origin).hostname;
    return new URL(origin).protocol === "https:" && (host === "facebook.com" || host.endsWith(".facebook.com"));
  } catch {
    return false;
  }
}

/** Reads Meta's WA_EMBEDDED_SIGNUP session message (v4 sends waba_id; v5 sends messaging_account_ids). */
export function readSessionMessage(data: unknown): Session | { cancelled: true } | null {
  let parsed: unknown = data;
  if (typeof data === "string") {
    try {
      parsed = JSON.parse(data);
    } catch {
      return null;
    }
  }
  const d = parsed as { type?: string; event?: string; data?: { waba_id?: string; phone_number_id?: string; messaging_account_ids?: string[] } };
  if (d?.type !== "WA_EMBEDDED_SIGNUP") return null;
  if (d.event === "CANCEL" || d.event === "ERROR") return { cancelled: true };
  if (d.event !== "FINISH" && d.event !== "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") return null;
  return { event: d.event, wabaId: String(d.data?.waba_id ?? d.data?.messaging_account_ids?.[0] ?? ""), phoneNumberId: String(d.data?.phone_number_id ?? "") };
}

export function WhatsAppConnect({ appId, configId, graphVersion, action, labels }: { appId: string; configId: string; graphVersion: string; action: (form: FormData) => Promise<void>; labels: WhatsAppConnectLabels }) {
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const session = useRef<Session | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!isMetaOrigin(event.origin)) return;
      const s = readSessionMessage(event.data);
      if (!s) return;
      if ("cancelled" in s) {
        session.current = null;
        setNote(labels.cancelled);
        setBusy(false);
      } else session.current = s;
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [labels.cancelled]);

  const init = () => {
    window.FB?.init({ appId, autoLogAppEvents: true, xfbml: false, version: graphVersion });
    setReady(true);
  };

  const submit = (code: string) => {
    // The session message usually arrives before the login callback; wait briefly if not.
    let tries = 0;
    const go = () => {
      const s = session.current;
      if (!s && tries++ < 20) return void setTimeout(go, 250);
      const form = new FormData();
      form.set("code", code);
      form.set("wabaId", s?.wabaId ?? "");
      form.set("phoneNumberId", s?.phoneNumberId ?? "");
      form.set("event", s?.event ?? "");
      startTransition(async () => {
        await action(form);
        setBusy(false);
      });
    };
    go();
  };

  const connect = () => {
    if (!window.FB) return;
    setNote(null);
    setBusy(true);
    session.current = null;
    window.FB.login(
      (response) => {
        const code = response.authResponse?.code;
        if (code) submit(code);
        else {
          setBusy(false);
          setNote((n) => n ?? labels.failed);
        }
      },
      {
        config_id: configId,
        response_type: "code",
        override_default_response_type: true,
        extras: { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" },
      },
    );
  };

  return (
    <div className="grid gap-2">
      <Script src="https://connect.facebook.net/en_US/sdk.js" strategy="afterInteractive" crossOrigin="anonymous" onLoad={init} onReady={() => window.FB && setReady(true)} />
      <div>
        <Button type="button" size="sm" onClick={connect} disabled={!ready || busy || pending}>
          {busy || pending ? labels.connecting : ready ? labels.connect : labels.loading}
        </Button>
      </div>
      {note && <p className="text-xs text-destructive" role="status">{note}</p>}
    </div>
  );
}
