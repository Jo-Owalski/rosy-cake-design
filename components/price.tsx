// Adapted from vercel/commerce components/price.tsx (MIT): integer cents, CAD.
export function Price({ cents, className, prefix }: { cents: number; className?: string; prefix?: string }) {
  return (
    <p suppressHydrationWarning className={className}>
      {prefix ? `${prefix} ` : ""}
      {new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(cents / 100)}
    </p>
  );
}
