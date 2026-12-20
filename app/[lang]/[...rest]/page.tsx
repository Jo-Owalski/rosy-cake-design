import { notFound } from "next/navigation";

// Unknown paths under a locale render the localized not-found page (Next.js i18n-routing example).
export default function CatchAll() {
  notFound();
}
