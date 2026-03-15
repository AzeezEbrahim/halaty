import { cn } from "@workspace/ui/lib/utils";
import { DATE_RANGES, type DateRange } from "@/hooks/use-health-trends";

export function DateRangePills({
  value,
  onChange,
}: {
  value: DateRange;
  onChange: (range: DateRange) => void;
}) {
  return (
    <div className="flex items-center rounded-md border border-border/60 p-0.5">
      {DATE_RANGES.map((r) => (
        <button
          key={r.key}
          type="button"
          className={cn(
            "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
            value === r.key
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:text-foreground"
          )}
          onClick={() => onChange(r.key)}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}
