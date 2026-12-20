import { updateSession } from "@/lib/supabase/proxy";
import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, hasLocale, localeFromPath, negotiateLocale } from "@/lib/i18n/config";

/** Paths served outside the [lang] segment (no locale prefix). */
const UNLOCALIZED = /^\/(api|media|_next|robots\.txt|sitemap\.xml|favicon\.ico|brand|images)(\/|$)/;

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (UNLOCALIZED.test(pathname) || /\.[a-z0-9]+$/i.test(pathname)) return await updateSession(request);

  const locale = localeFromPath(pathname);
  if (!locale) {
    // Locale negotiation as in the Next.js i18n guide: remembered choice, then Accept-Language.
    const saved = request.cookies.get(LOCALE_COOKIE)?.value;
    const chosen = hasLocale(saved) ? saved : negotiateLocale(request.headers.get("accept-language"));
    const url = request.nextUrl.clone();
    url.pathname = `/${chosen}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  const response = await updateSession(request);
  // Keep the cookie in step with the URL so Server Actions and Route Handlers know the language.
  if (request.cookies.get(LOCALE_COOKIE)?.value !== locale) {
    response.cookies.set(LOCALE_COOKIE, locale, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  }
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - images - .svg, .png, .jpg, .jpeg, .gif, .webp
     * Feel free to modify this pattern to include more paths.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
