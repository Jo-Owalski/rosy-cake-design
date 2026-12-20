import { UpdatePasswordForm } from "@/components/update-password-form";
import { getDictionary, getLocale } from "@/lib/i18n/server";

export default async function Page() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <UpdatePasswordForm locale={locale} t={t.auth} />
      </div>
    </div>
  );
}
