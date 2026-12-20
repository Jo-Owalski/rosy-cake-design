import Link from "next/link";

export function DemoBanner() {
  return (
    <div role="note" className="bg-ink text-bone text-center text-xs tracking-wide px-4 py-2">
      <strong className="font-semibold">DEMO</strong> — fictional orders, prices and contacts. No real payments or messages are sent.
    </div>
  );
}

const NAV = [
  { href: "/menu", label: "Cakes & cupcakes" },
  { href: "/custom", label: "Custom & wedding" },
  { href: "/custom?type=catering", label: "Catering" },
  { href: "/track", label: "Track an order" },
];

export function SiteHeader({ name }: { name: string }) {
  return (
    <header className="border-b border-line bg-bone/95 backdrop-blur supports-[backdrop-filter]:bg-bone/80 sticky top-0 z-30">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
        <Link href="/" className="flex items-center gap-3" aria-label={`${name} — home`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.svg" alt="" width={52} height={52} className="h-[52px] w-[52px] -my-1" />
          <span className="font-display text-xl tracking-[0.18em] uppercase hidden sm:inline">{name}</span>
        </Link>
        <nav aria-label="Main" className="hidden md:flex items-center gap-6 text-sm">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="hover:text-rose transition-colors">
              {n.label}
            </Link>
          ))}
        </nav>
        <Link href="/menu" className="btn btn-primary !min-h-[40px] !py-2 text-sm">
          Order a cake
        </Link>
      </div>
      <nav aria-label="Main mobile" className="md:hidden overflow-x-auto border-t border-line">
        <ul className="flex gap-5 px-5 py-2 text-sm whitespace-nowrap">
          {NAV.map((n) => (
            <li key={n.href}>
              <Link href={n.href} className="inline-block py-2">
                {n.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}

export function SiteFooter({ name, email, phone, address, hours }: { name: string; email: string; phone: string; address: string; hours: { day: string; hours: string }[] }) {
  return (
    <footer className="mt-auto bg-chocolate text-bone">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-4">
        <div className="md:col-span-2">
          <p className="font-display text-3xl tracking-[0.14em] uppercase">{name}</p>
          <p className="mt-3 max-w-sm text-sm text-bone/75">Cakes and pastry baked to order in Calgary. Pickup and local delivery.</p>
        </div>
        <div className="text-sm space-y-1.5">
          <p className="eyebrow !text-brass mb-2">Visit & contact</p>
          <p>{address}</p>
          <p><a className="underline-offset-4 hover:underline" href={`mailto:${email}`}>{email}</a></p>
          <p>{phone}</p>
        </div>
        <div className="text-sm">
          <p className="eyebrow !text-brass mb-2">Hours</p>
          <dl className="space-y-1">
            {hours.map((h) => (
              <div key={h.day} className="flex justify-between gap-4"><dt>{h.day}</dt><dd className="text-bone/80">{h.hours}</dd></div>
            ))}
          </dl>
        </div>
      </div>
      <div className="border-t border-bone/15">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-5 py-5 text-xs text-bone/70">
          <p>© {name}</p>
          <p className="flex gap-4"><a href="/policies" className="hover:underline">Policies & allergens</a><a href="/admin" className="hover:underline">Owner login</a></p>
        </div>
      </div>
    </footer>
  );
}
