"use client";

import { useParams } from "next/navigation";

/**
 * Screen-reader announcement for a loading screen. loading.tsx files get no params, so the
 * server passes both dictionary strings and the current [lang] picks one here.
 */
export function LoadingLabel({ labels }: { labels: { en: string; fr: string } }) {
  const { lang } = useParams<{ lang?: string }>();
  return <span className="sr-only">{lang === "fr" ? labels.fr : labels.en}</span>;
}
