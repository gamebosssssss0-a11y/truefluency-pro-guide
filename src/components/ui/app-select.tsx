import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const EMPTY = "__tf_empty__";

export type AppSelectOption = { value: string; label: string };

/** Themed dropdown used everywhere instead of native selects; supports an empty value. */
export function AppSelect({ id, value, onValueChange, options, placeholder, disabled, ariaLabel, className }: {
  id?: string; value: string; onValueChange: (v: string) => void; options: AppSelectOption[];
  placeholder?: string; disabled?: boolean; ariaLabel?: string; className?: string;
}) {
  const mapped = options.map((o) => ({ ...o, value: o.value === "" ? EMPTY : o.value }));
  return (
    <Select value={value === "" ? EMPTY : value} onValueChange={(v) => onValueChange(v === EMPTY ? "" : v)} disabled={disabled}>
      <SelectTrigger id={id} aria-label={ariaLabel} className={cn("h-11 w-full rounded-xl border-border bg-card text-sm font-medium normal-case tracking-normal text-foreground", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-h-72 rounded-xl">
        {mapped.map((o) => <SelectItem key={o.value} value={o.value} className="min-h-11">{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
