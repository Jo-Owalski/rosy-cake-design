import { logout } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";

/** Server-action logout (works for Supabase sessions and the demo cookie). */
export function LogoutButton({ className }: { className?: string }) {
  return (
    <form action={logout}>
      <Button type="submit" variant="ghost" size="sm" className={className}>Log out</Button>
    </form>
  );
}
