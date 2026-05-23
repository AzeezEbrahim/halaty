"use client";
import * as React from "react";
import { IconLink, IconSearch, IconPlus } from "@tabler/icons-react";
import { Input } from "@workspace/ui/components/input";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { SelectableRecordCard } from "./selectable-record-card";
import { useLocale } from "@/components/providers/locale-provider";
import { FileTypeIcon } from "@/components/shared/file-type-icon";

interface Document {
  id: string;
  title: string;
  document_date: string | null;
  hospital_name: string | null;
  doctor_name: string | null;
  file_format: string;
}

interface ImagingStudyOption {
  id: string;
  title: string;
  modality: string;
}

interface WizardStepDocumentsProps {
  documents: Document[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  selectedImagingStudies: ImagingStudyOption[];
  documentImagingLinks: Record<string, string>;
  onLinkChange: (docId: string, imagingId: string | null) => void;
}

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory", year: "numeric", month: "short", day: "numeric" });
}

export function WizardStepDocuments({ documents, selectedIds, onToggle, selectedImagingStudies, documentImagingLinks, onLinkChange }: WizardStepDocumentsProps) {
  const { t, locale } = useLocale();
  const [search, setSearch] = React.useState("");

  const filtered = React.useMemo(() => {
    if (!search.trim()) return documents;
    const q = search.toLowerCase();
    return documents.filter(d => d.title.toLowerCase().includes(q) || d.hospital_name?.toLowerCase().includes(q) || d.doctor_name?.toLowerCase().includes(q));
  }, [documents, search]);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t("caseStudies.wizard.selectDocuments")}</CardTitle>
            <CardDescription>{t("caseStudies.wizard.selectDocumentsDesc")}</CardDescription>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Badge variant="secondary">{t("caseStudies.wizard.selectedCount").replace("{count}", String(selectedIds.size))}</Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.open("/dashboard/documents", "_blank")}
              className="gap-2"
            >
              <IconPlus className="h-4 w-4" />
              <span className="hidden sm:inline">{t("caseStudies.wizard.uploadDocument") || "Upload Document"}</span>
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
              <p>{t("caseStudies.wizard.noDocuments")}</p>
            </div>
          ) : (
            <div className="space-y-2 pe-3">
              {filtered.map(doc => {
                const isSelected = selectedIds.has(doc.id);
                const showLinkSelect = isSelected && selectedImagingStudies.length > 0;
                return (
                  <div key={doc.id}>
                    <SelectableRecordCard
                      isSelected={isSelected}
                      onToggle={() => onToggle(doc.id)}
                      onPreview={() => window.open(`/dashboard/documents/${doc.id}`, "_blank")}
                      icon={<FileTypeIcon type="document" format={doc.file_format} size="xs" />}
                      title={doc.title}
                      subtitle={doc.hospital_name || doc.doctor_name || ""}
                      badge={doc.file_format?.toUpperCase()}
                      date={formatDate(doc.document_date, locale)}
                    />
                    {showLinkSelect && (
                      <div className="flex items-center gap-2 ms-4 sm:ms-12 mt-1 mb-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <IconLink className="h-3.5 w-3.5 text-muted-foreground shrink-0 cursor-help" />
                          </TooltipTrigger>
                          <TooltipContent side="top">
                            <p>{t("caseStudies.wizard.linkToImagingTooltip") || "Attach imaging to this document"}</p>
                          </TooltipContent>
                        </Tooltip>
                        <Select
                          value={documentImagingLinks[doc.id] ?? "none"}
                          onValueChange={(value) => onLinkChange(doc.id, value === "none" ? null : value)}
                        >
                          <SelectTrigger className="h-7 text-xs w-auto min-w-[180px] max-w-[280px]">
                            <SelectValue placeholder={t("caseStudies.wizard.linkToImaging") || "Link to imaging..."} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">
                              {t("common.none") || "None"}
                            </SelectItem>
                            {selectedImagingStudies.map((study) => (
                              <SelectItem key={study.id} value={study.id}>
                                {study.title} ({study.modality})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
