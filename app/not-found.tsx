import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-5 py-24 text-center">
      <p className="eyebrow">Not found</p>
      <h1 className="mt-2 font-display text-5xl">We couldn&apos;t find that page.</h1>
      <Button asChild size="lg" className="mt-8 rounded-full"><Link href="/">Back to home</Link></Button>
    </main>
  );
}
