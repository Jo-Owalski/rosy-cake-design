import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-5 py-24 text-center">
      <p className="eyebrow">Not found</p>
      <h1 className="mt-2 font-display text-5xl">We couldn&apos;t find that page.</h1>
      <Link href="/" className="btn btn-primary mt-8">Back to home</Link>
    </main>
  );
}
