"use client";
import * as React from "react";
import Link from "next/link";
import { IconFileDescription, IconSearch } from "@tabler/icons-react";
import { Input } from "@workspace/ui/components/input";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { SelectableRecordCard } from "./selectable-record-card";
import { useLocale } from "@/components/providers/locale-provider";

interface Document {
  id: string;
  title: string;
  document_date: string | null;
  hospital_name: string | null;
  doctor_name: string | null;
  file_format: string;
}

interface WizardStepDocumentsProps {
  documents: Document[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
}

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { year: "numeric", month: "short", day: "numeric" });
}

export function WizardStepDocuments({ documents, selectedIds, onToggle }: WizardStepDocumentsProps) {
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
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>{t("caseStudies.wizard.selectDocuments")}</CardTitle>
            <CardDescription>{t("caseStudies.wizard.selectDocumentsDesc")}</CardDescription>
          </div>
          <Badge variant="secondary">{t("caseStudies.wizard.selectedCount").replace("{count}", String(selectedIds.size))}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative">
          <IconSearch className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder={t("caseStudies.wizard.searchPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} className="ps-9" />
        </div>
        <ScrollArea className="h-[350px] -me-3">
          {filtered.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground pe-3">
              <p>{t("caseStudies.wizard.noDocuments")}</p>
              {documents.length === 0 && (
                <Button variant="outline" size="sm" className="mt-3" asChild>
                  <Link href="/dashboard/documents/upload">{t("caseStudies.wizard.uploadDocument") || "Upload Document"}</Link>
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2 pe-3">
              {filtered.map(doc => (
                <SelectableRecordCard
                  key={doc.id}
                  isSelected={selectedIds.has(doc.id)}
                  onToggle={() => onToggle(doc.id)}
                  onPreview={() => window.open(`/dashboard/documents/${doc.id}`, "_blank")}
                  icon={<IconFileDescription className="h-4 w-4" />}
                  title={doc.title}
                  subtitle={doc.hospital_name || doc.doctor_name || ""}
                  badge={doc.file_format?.toUpperCase()}
                  date={formatDate(doc.document_date, locale)}
                />
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
