import { logout } from "@/app/[lang]/auth/actions";
import { Button } from "@/components/ui/button";

/** Server-action logout (works for Supabase sessions and the demo cookie). */
export function LogoutButton({ className, label }: { className?: string; label: string }) {
  return (
    <form action={logout}>
      <Button type="submit" variant="ghost" size="sm" className={className}>{label}</Button>
    </form>
  );
}
