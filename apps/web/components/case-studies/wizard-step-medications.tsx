"use client";
import * as React from "react";
import { IconSearch, IconPlus } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { SelectableRecordCard } from "./selectable-record-card";
import { useLocale } from "@/components/providers/locale-provider";
import { FileTypeIcon } from "@/components/shared/file-type-icon";

interface Medication {
  id: string;
  name: string;
  dosage_amount: number | null;
  dosage_unit: string | null;
  frequency_count: number | null;
  frequency_unit: string | null;
  is_active: boolean;
  photo_path: string | null;
}

interface WizardStepMedicationsProps {
  medications: Medication[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
}

function formatDosage(med: Medication): string {
  if (med.dosage_amount && med.dosage_unit) {
    return `${med.dosage_amount} ${med.dosage_unit}`;
  }
  return "";
}

function formatFrequency(unit: string | null, count: number | null): string {
  if (!unit) return "";
  if (unit === "as_needed") return "As needed";
  if (!count) return "";
  if (count === 1) {
    const labels: Record<string, string> = { hour: "Hourly", day: "Daily", week: "Weekly", month: "Monthly", year: "Yearly" };
    return labels[unit] ?? unit;
  }
  const plurals: Record<string, string> = { hour: "hours", day: "days", week: "weeks", month: "months", year: "years" };
  return `Every ${count} ${plurals[unit] ?? unit}`;
}

export function WizardStepMedications({ medications, selectedIds, onToggle }: WizardStepMedicationsProps) {
  const { t } = useLocale();
  const [search, setSearch] = React.useState("");

  const filtered = React.useMemo(() => {
    if (!search.trim()) return medications;
    const q = search.toLowerCase();
    return medications.filter(m => m.name.toLowerCase().includes(q));
  }, [medications, search]);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t("caseStudies.wizard.selectMedications")}</CardTitle>
            <CardDescription>{t("caseStudies.wizard.selectMedicationsDesc")}</CardDescription>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Badge variant="secondary">
              {t("caseStudies.wizard.selectedCount").replace("{count}", String(selectedIds.size))}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.open("/dashboard/medications", "_blank")}
              className="gap-2"
            >
              <IconPlus className="h-4 w-4" />
              <span className="hidden sm:inline">{t("caseStudies.wizard.uploadMedication") || "Add Medication"}</span>
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative">
          <IconSearch className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder={t("caseStudies.wizard.searchPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} className="ps-9" />
        </div>
        <ScrollArea type="always" className="h-[250px] sm:h-[350px] -me-3">
          <div className="space-y-2 pe-3">
            <Alert>
              <AlertDescription>{t("caseStudies.wizard.allActivePreselected")}</AlertDescription>
            </Alert>
            {filtered.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <p>{t("caseStudies.wizard.noMedications")}</p>
              </div>
            ) : (
              filtered.map(med => (
                <SelectableRecordCard
                  key={med.id}
                  isSelected={selectedIds.has(med.id)}
                  onToggle={() => onToggle(med.id)}
                  icon={med.photo_path ? (
                    <img
                      src={`/api/medications/${med.id}/photo`}
                      alt={med.name}
                      className="h-8 w-8 rounded-lg object-cover"
                    />
                  ) : (
                    <FileTypeIcon type="medication" size="xs" />
                  )}
                  title={med.name}
                  subtitle={[formatDosage(med), formatFrequency(med.frequency_unit, med.frequency_count)].filter(Boolean).join(" - ")}
                  badge={med.is_active ? "Active" : "Inactive"}
                  badgeVariant={med.is_active ? "default" : "secondary"}
                />
              ))
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
