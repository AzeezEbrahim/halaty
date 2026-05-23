import Link from "next/link";
import { IconAlertTriangle, IconChevronRight } from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { cn } from "@workspace/ui/lib/utils";
import type { LabResultWithDocument } from "@/lib/queries/health-data";

function formatDate(dateString: string | null, locale: string = "en", noDateText: string = "No date"): string {
  if (!dateString) return noDateText;
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function ConfidenceBadge({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100);
  const variant = pct >= 65 ? "default" : pct >= 40 ? "secondary" : "outline";
  return (
    <Badge variant={variant} className="text-[10px] h-5 font-mono">
      {pct}%
    </Badge>
  );
}

export function LabResultItem({
  result,
  compact = false,
  locale = "en",
  noDateText = "No date",
  criticalText = "Critical",
  abnormalText = "Abnormal",
  refText = "Ref",
}: {
  result: LabResultWithDocument;
  compact?: boolean;
  locale?: string;
  noDateText?: string;
  criticalText?: string;
  abnormalText?: string;
  refText?: string;
}) {
  const displayValue = result.normalized_value ?? result.value;
  const displayUnit = result.normalized_value != null ? (result.canonical_unit ?? result.unit) : result.unit;

  return (
    <Link href={`/dashboard/documents/${result.document_id}`}>
      <div
        className={cn(
          "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors hover:bg-muted/50",
          result.is_abnormal && "border-destructive/50 bg-destructive/5"
        )}
      >
        <div className="flex-1 min-w-0">
          {!compact && (
            <p className="text-sm font-medium truncate">{result.test_name}</p>
          )}
          <div className="flex items-center gap-2 mt-0.5">
            <span
              className={cn(
                "text-lg font-semibold",
                result.is_abnormal ? "text-destructive" : "text-foreground"
              )}
            >
              {Number(displayValue).toFixed(2)}
            </span>
            <span className="text-sm text-muted-foreground">{displayUnit}</span>
            {result.is_abnormal && (
              <Badge variant="destructive" className="text-[10px] h-5">
                {result.is_critical ? criticalText : abnormalText}
              </Badge>
            )}
          </div>
          {(result.reference_min || result.reference_max) && (
            <p className="text-xs text-muted-foreground mt-1">
              {refText}: {result.reference_min ?? "—"} - {result.reference_max ?? "—"} {displayUnit}
            </p>
          )}
        </div>
        <div className="text-end shrink-0">
          <div className="flex items-center justify-end gap-1.5 mb-0.5">
            {result.extraction_confidence != null && (
              <ConfidenceBadge confidence={Number(result.extraction_confidence)} />
            )}
            {result.needs_review && (
              <Badge variant="outline" className="text-[10px] h-5 border-amber-500/50 text-amber-600">
                <IconAlertTriangle className="h-3 w-3 me-0.5" />
              </Badge>
            )}
            {result.verified_by_user && (
              <Badge variant="outline" className="text-[10px] h-5 border-green-500/50 text-green-600">
                ✓
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{formatDate(result.test_date, locale, noDateText)}</p>
          {result.document && (
            <p className="text-xs text-muted-foreground truncate max-w-[100px]">
              {result.document.hospital_name || result.document.title}
            </p>
          )}
        </div>
        <IconChevronRight className="h-4 w-4 text-muted-foreground shrink-0 rtl:rotate-180" />
      </div>
    </Link>
  );
}
