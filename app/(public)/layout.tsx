import { DemoBanner, SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { brandCss, readState } from "@/lib/data";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const s = await readState((st) => st.settings);
  return (
    <>
      <style>{brandCss(s.brand.colors)}</style>
      {s.isDemoData && <DemoBanner />}
      <SiteHeader name={s.brand.name} />
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter name={s.brand.name} email={s.contactEmail} phone={s.contactPhone} address={s.address} hours={s.openingHours} />
    </>
  );
}
