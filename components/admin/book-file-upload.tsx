"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bookUploadTarget, confirmBookFile, uploadBookFileAction } from "@/app/[lang]/admin/_actions/book";

type T = { choose: string; upload: string; uploading: string; done: string; failed: string; notPdf: string };

/**
 * PDF for one language. On the live site the file goes straight to private storage through a
 * one-time link (large books), then the server checks it really is a PDF before using it.
 */
export function BookFileUpload({ lang, t }: { lang: "en" | "fr"; t: T }) {
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const send = () => start(async () => {
    const file = input.current?.files?.[0];
    if (!file) return setNote(t.choose);
    if (file.type && file.type !== "application/pdf") return setNote(t.notPdf);
    setNote(t.uploading);
    const target = await bookUploadTarget();
    if (!target.ok) return setNote(target.error);
    if (target.mode === "server") {
      const form = new FormData();
      form.set("file", file);
      await uploadBookFileAction(lang, form); // redirects with a message
      return;
    }
    const res = await fetch(target.url, { method: "PUT", headers: { "Content-Type": "application/pdf", "x-upsert": "false" }, body: file });
    if (!res.ok) return setNote(t.failed);
    const ok = await confirmBookFile(lang, target.key);
    if (!ok.ok) return setNote(ok.error ?? t.failed);
    setNote(t.done);
    router.refresh();
  });

  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
      <Input ref={input} type="file" accept="application/pdf" aria-label={t.choose} />
      <Button type="button" variant="outline" size="sm" onClick={send} disabled={pending}>{pending ? t.uploading : t.upload}</Button>
      {note && <p className="text-xs text-muted-foreground sm:col-span-2" role="status">{note}</p>}
    </div>
  );
}
