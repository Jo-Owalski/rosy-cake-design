import { Label } from "@/components/ui/label";

export function Field({ id, label, hint, error, children, className }: { id: string; label: React.ReactNode; hint?: string; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`grid gap-2 ${className ?? ""}`}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-err`} className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

export function Choice({ name, options, value, onChange }: { name: string; options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-2">
      {options.map((o) => (
        <label key={o.value} className="flex-1 cursor-pointer rounded-md border border-line bg-card px-3 py-2 text-center text-sm has-[:checked]:border-rose has-[:checked]:ring-1 has-[:checked]:ring-rose has-[:focus-visible]:ring-2">
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
          {o.label}
        </label>
      ))}
    </div>
  );
}
