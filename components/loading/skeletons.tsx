import { Skeleton } from "@/components/ui/skeleton";
import en from "@/lib/i18n/dictionaries/en";
import fr from "@/lib/i18n/dictionaries/fr";
import { LoadingLabel } from "./loading-label";

/**
 * Instant loading screens (Next.js loading.tsx → Suspense fallback): shown the moment a link is
 * clicked while the page's data loads from the database. Shapes follow the real layouts so the
 * page does not jump when it arrives.
 */
const labels = { en: en.common.loading, fr: fr.common.loading };

function Status({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <LoadingLabel labels={labels} />
      {children}
    </div>
  );
}

const Tone = ({ className }: { className?: string }) => <Skeleton className={`rounded-[var(--radius)] bg-candy-pink/45 ${className ?? ""}`} />;

/** Storefront: heading, then a grid of product cards. */
export function StorefrontSkeleton() {
  return (
    <Status className="mx-auto max-w-6xl px-5 py-12">
      <Tone className="h-3 w-24" />
      <Tone className="mt-4 h-10 w-2/3 max-w-md" />
      <Tone className="mt-3 h-4 w-1/2 max-w-sm" />
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="grid gap-3">
            <Tone className="aspect-[4/3] w-full" />
            <Tone className="h-5 w-3/4" />
            <Tone className="h-4 w-1/3" />
          </div>
        ))}
      </div>
    </Status>
  );
}

/** Admin: page title, a row of stat cards, then a table. */
export function AdminSkeleton() {
  return (
    <Status className="grid gap-6">
      <div className="grid gap-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24" />)}
      </div>
      <div className="grid gap-2 border border-line bg-card p-4">
        <Skeleton className="h-9 w-full" />
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)}
      </div>
    </Status>
  );
}
