"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  IconCheck,
  IconLoader2,
  IconSparkles,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/sheet";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { Badge } from "@workspace/ui/components/badge";
import { batchUpdateLabResults } from "@/lib/actions/lab-results";
import type { LabResultSuggestion } from "@/lib/ai/client";
import type { LabResultWithStatus } from "@/lib/queries/documents";

interface BatchReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suggestions: LabResultSuggestion[];
  labResults: LabResultWithStatus[];
  t: (key: string) => string;
}

export function BatchReviewDialog({
  open,
  onOpenChange,
  suggestions,
  labResults,
  t,
}: BatchReviewDialogProps) {
  const router = useRouter();
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [isAccepting, setIsAccepting] = React.useState(false);

  // Auto-select all suggestions that have changes
  React.useEffect(() => {
    const withChanges = suggestions
      .filter((s) => hasChanges(s))
      .map((s) => s.lab_result_id);
    setSelected(new Set(withChanges));
  }, [suggestions]);

  const labResultMap = React.useMemo(() => {
    const map = new Map<string, LabResultWithStatus>();
    for (const lr of labResults) map.set(lr.id, lr);
    return map;
  }, [labResults]);

  const toggleSelection = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAcceptSelected = async () => {
    if (selected.size === 0) {
      toast.warning(t("documentDetail.ai.noneSelected"));
      return;
    }

    setIsAccepting(true);
    try {
      const updates = suggestions
        .filter((s) => selected.has(s.lab_result_id))
        .map((s) => {
          const input: Record<string, unknown> = { needsReview: false, verifiedByUser: true, aiNotes: null };
          if (s.suggested_value != null) input.value = s.suggested_value;
          if (s.suggested_unit != null) input.unit = s.suggested_unit;
          if (s.suggested_ref_min !== undefined) input.referenceMin = s.suggested_ref_min;
          if (s.suggested_ref_max !== undefined) input.referenceMax = s.suggested_ref_max;
          if (s.suggested_is_abnormal != null) input.isAbnormal = s.suggested_is_abnormal;
          return { labResultId: s.lab_result_id, input };
        });

      const res = await batchUpdateLabResults(updates);
      if (res.success) {
        toast.success(
          t("documentDetail.ai.batchSuccess").replace("{count}", String(res.data?.updated ?? 0))
        );
        onOpenChange(false);
        router.refresh();
      } else {
        toast.error(t("documentDetail.ai.batchError"));
      }
    } catch {
      toast.error(t("documentDetail.ai.batchError"));
    } finally {
      setIsAccepting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-lg flex flex-col overflow-hidden">
        <SheetHeader className="shrink-0">
          <SheetTitle className="flex items-center gap-2">
            <IconSparkles className="h-5 w-5 text-primary" />
            {t("documentDetail.ai.batchReview")}
          </SheetTitle>
          <SheetDescription>
            {t("documentDetail.ai.batchReviewDesc")}
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 min-h-0 -mx-6 px-6">
          <div className="space-y-3 py-4">
            {suggestions.map((suggestion) => {
              const lr = labResultMap.get(suggestion.lab_result_id);
              const changed = hasChanges(suggestion);
              const isSelected = selected.has(suggestion.lab_result_id);

              return (
                <div
                  key={suggestion.lab_result_id}
                  className="rounded-lg border p-3 space-y-2"
                >
                  <div className="flex items-center gap-3">
                    {changed && (
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleSelection(suggestion.lab_result_id)}
                      />
                    )}
                    <span className="text-sm font-medium flex-1">
                      {lr?.test_name ?? suggestion.lab_result_id}
                    </span>
                    {suggestion.confidence > 0 && (
                      <Badge variant="secondary" className="text-[10px]">
                        {Math.round(suggestion.confidence * 100)}%
                      </Badge>
                    )}
                  </div>

                  {changed ? (
                    <div className="space-y-1 text-sm ms-7">
                      {suggestion.suggested_value != null && suggestion.suggested_value !== suggestion.current_value && (
                        <DiffLine
                          label={t("documentDetail.ai.value")}
                          current={suggestion.current_value}
                          suggested={suggestion.suggested_value}
                          mono
                        />
                      )}
                      {suggestion.suggested_unit != null && suggestion.suggested_unit !== suggestion.current_unit && (
                        <DiffLine
                          label={t("documentDetail.ai.unit")}
                          current={suggestion.current_unit}
                          suggested={suggestion.suggested_unit}
                        />
                      )}
                      {suggestion.suggested_ref_min !== undefined && suggestion.suggested_ref_min !== suggestion.current_ref_min && (
                        <DiffLine
                          label={t("documentDetail.ai.refMin")}
                          current={suggestion.current_ref_min}
                          suggested={suggestion.suggested_ref_min}
                          mono
                        />
                      )}
                      {suggestion.suggested_ref_max !== undefined && suggestion.suggested_ref_max !== suggestion.current_ref_max && (
                        <DiffLine
                          label={t("documentDetail.ai.refMax")}
                          current={suggestion.current_ref_max}
                          suggested={suggestion.suggested_ref_max}
                          mono
                        />
                      )}
                      {suggestion.reasoning && (
                        <p className="text-xs text-muted-foreground italic mt-1">
                          {suggestion.reasoning}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground ms-7">
                      {t("documentDetail.ai.noChanges")}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </ScrollArea>

        <SheetFooter className="shrink-0 gap-2 sm:gap-2 border-t pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("documentDetail.ai.cancel")}
          </Button>
          <Button onClick={handleAcceptSelected} disabled={isAccepting || selected.size === 0}>
            {isAccepting ? (
              <IconLoader2 className="h-4 w-4 animate-spin me-2" />
            ) : (
              <IconCheck className="h-4 w-4 me-2" />
            )}
            {t("documentDetail.ai.acceptSelected")} ({selected.size})
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function hasChanges(s: LabResultSuggestion): boolean {
  return (
    (s.suggested_value != null && s.suggested_value !== s.current_value) ||
    (s.suggested_unit != null && s.suggested_unit !== s.current_unit) ||
    (s.suggested_ref_min !== undefined && s.suggested_ref_min !== s.current_ref_min) ||
    (s.suggested_ref_max !== undefined && s.suggested_ref_max !== s.current_ref_max)
  );
}

function DiffLine({
  label,
  current,
  suggested,
  mono,
}: {
  label: string;
  current: string | number | null;
  suggested: string | number | null;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-muted-foreground w-14 shrink-0">{label}:</span>
      <span className={`line-through text-red-500 ${mono ? "font-mono" : ""}`}>
        {current ?? "—"}
      </span>
      <span className={`text-green-600 font-bold ${mono ? "font-mono" : ""}`}>
        {suggested ?? "—"}
      </span>
    </div>
  );
}
