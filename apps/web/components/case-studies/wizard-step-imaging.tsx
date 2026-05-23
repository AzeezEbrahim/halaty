"use client";
import * as React from "react";
import { IconSearch, IconPlus } from "@tabler/icons-react";
import { Input } from "@workspace/ui/components/input";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { SelectableRecordCard } from "./selectable-record-card";
import { useLocale } from "@/components/providers/locale-provider";
import { FileTypeIcon } from "@/components/shared/file-type-icon";

interface ImagingStudy {
  id: string;
  title: string;
  modality: string;
  study_date: string | null;
  body_part: string | null;
}

interface WizardStepImagingProps {
  imagingStudies: ImagingStudy[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
}

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory", year: "numeric", month: "short", day: "numeric" });
}

export function WizardStepImaging({ imagingStudies, selectedIds, onToggle }: WizardStepImagingProps) {
  const { t, locale } = useLocale();
  const [search, setSearch] = React.useState("");

  const filtered = React.useMemo(() => {
    if (!search.trim()) return imagingStudies;
    const q = search.toLowerCase();
    return imagingStudies.filter(s => s.title.toLowerCase().includes(q) || s.modality.toLowerCase().includes(q) || s.body_part?.toLowerCase().includes(q));
  }, [imagingStudies, search]);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t("caseStudies.wizard.selectImaging")}</CardTitle>
            <CardDescription>{t("caseStudies.wizard.selectImagingDesc")}</CardDescription>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Badge variant="secondary">{t("caseStudies.wizard.selectedCount").replace("{count}", String(selectedIds.size))}</Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.open("/dashboard/imaging", "_blank")}
              className="gap-2"
            >
              <IconPlus className="h-4 w-4" />
              <span className="hidden sm:inline">{t("caseStudies.wizard.uploadImaging") || "Upload Imaging"}</span>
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
          {filtered.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground pe-3">
              <p>{t("caseStudies.wizard.noImagingStudies")}</p>
            </div>
          ) : (
            <div className="space-y-2 pe-3">
              {filtered.map(study => (
                <SelectableRecordCard
                  key={study.id}
                  isSelected={selectedIds.has(study.id)}
                  onToggle={() => onToggle(study.id)}
                  onPreview={() => window.open(`/dashboard/imaging/${study.id}`, "_blank")}
                  icon={<FileTypeIcon type="imaging" size="xs" />}
                  title={study.title}
                  subtitle={`${study.modality}${study.body_part ? ` - ${study.body_part}` : ""}`}
                  badge={study.modality}
                  date={formatDate(study.study_date, locale)}
                />
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
