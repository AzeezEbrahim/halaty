"use client";

import * as React from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  IconArrowLeft,
  IconFolder,
  IconFileDescription,
  IconPhoto,
  IconSearch,
  IconCheck,
  IconGripVertical,
  IconX,
  IconLoader2,
  IconEye,
  IconCalendar,
  IconUser,
  IconBuilding,
  IconBodyScan,
} from "@tabler/icons-react";
import { toast } from "sonner";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Badge } from "@workspace/ui/components/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@workspace/ui/components/dialog";
import { createCaseStudy } from "@/lib/actions/case-studies";
import { useLocale } from "@/components/providers/locale-provider";
import type { Document } from "@/lib/queries/documents";
import type { ImagingStudy } from "@/lib/queries/imaging";
import type { Profile } from "@/lib/queries/profile";

interface CaseStudyNewPageClientProps {
  profiles: Profile[];
  documents: Document[];
  imagingStudies: ImagingStudy[];
  defaultProfileId: string;
}

interface SelectedRecord {
  id: string;
  type: "document" | "imaging";
  title: string;
  date: string | null;
}

interface PreviewRecord {
  id: string;
  type: "document" | "imaging";
  title: string;
  date: string | null;
  subtitle?: string;
  // Document fields
  hospital_name?: string | null;
  doctor_name?: string | null;
  ai_summary?: string | null;
  // Imaging fields
  modality?: string;
  body_part?: string | null;
  facility_name?: string | null;
}

// Sortable item component for selected records
function SortableRecord({
  record,
  onRemove,
}: {
  record: SelectedRecord;
  onRemove: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: record.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-2 p-2 rounded-lg border bg-card",
        isDragging && "opacity-50"
      )}
    >
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab touch-none text-muted-foreground hover:text-foreground"
        tabIndex={-1}
      >
        <IconGripVertical className="h-4 w-4" />
      </button>
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-primary/10 text-primary">
        {record.type === "document" ? (
          <IconFileDescription className="h-4 w-4" />
        ) : (
          <IconPhoto className="h-4 w-4" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{record.title}</p>
        {record.date && (
          <p className="text-xs text-muted-foreground">
            {new Date(record.date).toLocaleDateString()}
          </p>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="h-6 w-6 text-muted-foreground hover:text-destructive"
        onClick={onRemove}
      >
        <IconX className="h-4 w-4" />
        <span className="sr-only">Remove</span>
      </Button>
    </div>
  );
}

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// Quick Preview Modal
function RecordPreviewModal({
  record,
  isOpen,
  onClose,
  t,
  locale,
}: {
  record: PreviewRecord | null;
  isOpen: boolean;
  onClose: () => void;
  t: (key: string) => string;
  locale: string;
}) {
  if (!record) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              {record.type === "document" ? (
                <IconFileDescription className="h-5 w-5" />
              ) : (
                <IconPhoto className="h-5 w-5" />
              )}
            </div>
            <div>
              <DialogTitle className="text-start">{record.title}</DialogTitle>
              <DialogDescription className="text-start">
                {record.type === "document" ? t("caseStudyNew.previewDocument") : t("caseStudyNew.previewImaging")}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 pt-4">
          {/* Date */}
          {record.date && (
            <div className="flex items-center gap-3 text-sm">
              <IconCalendar className="h-4 w-4 text-muted-foreground" />
              <span>{formatDate(record.date, locale)}</span>
            </div>
          )}

          {/* Document-specific fields */}
          {record.type === "document" && (
            <>
              {record.hospital_name && (
                <div className="flex items-center gap-3 text-sm">
                  <IconBuilding className="h-4 w-4 text-muted-foreground" />
                  <span>{record.hospital_name}</span>
                </div>
              )}
              {record.doctor_name && (
                <div className="flex items-center gap-3 text-sm">
                  <IconUser className="h-4 w-4 text-muted-foreground" />
                  <span>{record.doctor_name}</span>
                </div>
              )}
              {record.ai_summary && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">{t("caseStudyNew.summary")}</p>
                  <p className="text-sm text-muted-foreground bg-muted/50 p-3 rounded-lg">
                    {record.ai_summary}
                  </p>
                </div>
              )}
            </>
          )}

          {/* Imaging-specific fields */}
          {record.type === "imaging" && (
            <>
              {record.modality && (
                <div className="flex items-center gap-3 text-sm">
                  <IconBodyScan className="h-4 w-4 text-muted-foreground" />
                  <span>{record.modality}</span>
                  {record.body_part && (
                    <span className="text-muted-foreground">• {record.body_part}</span>
                  )}
                </div>
              )}
              {record.facility_name && (
                <div className="flex items-center gap-3 text-sm">
                  <IconBuilding className="h-4 w-4 text-muted-foreground" />
                  <span>{record.facility_name}</span>
                </div>
              )}
            </>
          )}

          {/* No details available */}
          {!record.ai_summary && !record.hospital_name && !record.doctor_name &&
           !record.modality && !record.facility_name && !record.date && (
            <p className="text-sm text-muted-foreground text-center py-4">
              {t("caseStudyNew.noDetailsAvailable")}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function CaseStudyNewPageClient({
  profiles,
  documents,
  imagingStudies,
  defaultProfileId,
}: CaseStudyNewPageClientProps) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const formRef = React.useRef<HTMLFormElement>(null);

  // Form state
  const [formData, setFormData] = React.useState({
    title: "",
    description: "",
    profileId: defaultProfileId,
    patientDisplayName: "",
    chiefComplaint: "",
    historySummary: "",
  });

  // Selected records
  const [selectedRecords, setSelectedRecords] = React.useState<SelectedRecord[]>([]);

  // Search
  const [searchQuery, setSearchQuery] = React.useState("");

  // Preview modal state
  const [previewRecord, setPreviewRecord] = React.useState<PreviewRecord | null>(null);

  // Action state
  const [state, formAction, isPending] = useActionState(createCaseStudy, null);

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Handle form submission result
  React.useEffect(() => {
    if (state?.success) {
      toast.success(t("caseStudyNew.createSuccess"));
      router.push(`/dashboard/case-studies/${state.data?.caseStudyId}`);
    } else if (state && !state.success && state.error?._form) {
      toast.error(state.error._form[0]);
    }
  }, [state, router, t]);

  // Set default patient display name from selected profile (only when profile changes and name is empty)
  React.useEffect(() => {
    const selectedProfile = profiles.find((p) => p.id === formData.profileId);
    if (selectedProfile && !formData.patientDisplayName) {
      setFormData((prev) => ({
        ...prev,
        patientDisplayName: `${selectedProfile.first_name} ${selectedProfile.last_name}`.trim(),
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Only run when profileId changes, not when name changes
  }, [formData.profileId, profiles]);

  // Filter records based on search
  const filteredDocuments = React.useMemo(() => {
    if (!searchQuery) return documents;
    const query = searchQuery.toLowerCase();
    return documents.filter(
      (doc) =>
        doc.title.toLowerCase().includes(query) ||
        doc.hospital_name?.toLowerCase().includes(query) ||
        doc.doctor_name?.toLowerCase().includes(query)
    );
  }, [documents, searchQuery]);

  const filteredImaging = React.useMemo(() => {
    if (!searchQuery) return imagingStudies;
    const query = searchQuery.toLowerCase();
    return imagingStudies.filter(
      (study) =>
        study.title.toLowerCase().includes(query) ||
        study.body_part?.toLowerCase().includes(query) ||
        study.modality.toLowerCase().includes(query)
    );
  }, [imagingStudies, searchQuery]);

  // Handle record selection
  const handleSelectRecord = (
    record: { id: string; title: string; date: string | null },
    type: "document" | "imaging",
    selected: boolean
  ) => {
    if (selected) {
      setSelectedRecords((prev) => [
        ...prev,
        { id: record.id, type, title: record.title, date: record.date },
      ]);
    } else {
      setSelectedRecords((prev) => prev.filter((r) => r.id !== record.id));
    }
  };

  // Handle drag end
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setSelectedRecords((items) => {
        const oldIndex = items.findIndex((i) => i.id === active.id);
        const newIndex = items.findIndex((i) => i.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  // Handle form submit
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const form = new FormData(e.currentTarget);

    // Add selected records as JSON
    const items = selectedRecords.map((record) => ({
      documentId: record.type === "document" ? record.id : undefined,
      imagingStudyId: record.type === "imaging" ? record.id : undefined,
    }));
    form.set("items", JSON.stringify(items));

    formAction(form);
  };

  const isRecordSelected = (id: string) =>
    selectedRecords.some((r) => r.id === id);

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/dashboard/case-studies">
            <IconArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
            <span className="sr-only">Back</span>
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <IconFolder className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">{t("caseStudyNew.title")}</h1>
            <p className="text-sm text-muted-foreground">
              {t("caseStudyNew.subtitle")}
            </p>
          </div>
        </div>
      </div>

      {/* Two-column layout */}
      <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
        {/* Left: Record Selection */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>{t("caseStudyNew.selectRecords")}</CardTitle>
            <CardDescription>
              {t("caseStudyNew.selectRecordsDesc")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Search */}
            <div className="relative">
              <IconSearch className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t("caseStudyNew.searchPlaceholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="ps-9"
              />
            </div>

            {/* Tabs */}
            <Tabs defaultValue="all">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="all">
                  {t("caseStudyNew.tabs.all")} ({documents.length + imagingStudies.length})
                </TabsTrigger>
                <TabsTrigger value="documents">
                  {t("caseStudyNew.tabs.documents")} ({documents.length})
                </TabsTrigger>
                <TabsTrigger value="imaging">
                  {t("caseStudyNew.tabs.imaging")} ({imagingStudies.length})
                </TabsTrigger>
              </TabsList>

              <ScrollArea className="h-[400px] mt-4">
                <TabsContent value="all" className="space-y-2 mt-0">
                  {/* Documents */}
                  {filteredDocuments.map((doc) => (
                    <RecordItem
                      key={doc.id}
                      id={doc.id}
                      title={doc.title}
                      subtitle={doc.hospital_name || doc.doctor_name || ""}
                      date={doc.document_date}
                      type="document"
                      isSelected={isRecordSelected(doc.id)}
                      onSelect={(selected) =>
                        handleSelectRecord(
                          { id: doc.id, title: doc.title, date: doc.document_date },
                          "document",
                          selected
                        )
                      }
                      onPreview={() =>
                        setPreviewRecord({
                          id: doc.id,
                          type: "document",
                          title: doc.title,
                          date: doc.document_date,
                          hospital_name: doc.hospital_name,
                          doctor_name: doc.doctor_name,
                          ai_summary: doc.ai_summary,
                        })
                      }
                      locale={locale}
                      previewLabel={t("caseStudyNew.quickPreview")}
                    />
                  ))}
                  {/* Imaging */}
                  {filteredImaging.map((study) => (
                    <RecordItem
                      key={study.id}
                      id={study.id}
                      title={study.title}
                      subtitle={`${study.modality}${study.body_part ? ` - ${study.body_part}` : ""}`}
                      date={study.study_date}
                      type="imaging"
                      isSelected={isRecordSelected(study.id)}
                      onSelect={(selected) =>
                        handleSelectRecord(
                          { id: study.id, title: study.title, date: study.study_date },
                          "imaging",
                          selected
                        )
                      }
                      onPreview={() =>
                        setPreviewRecord({
                          id: study.id,
                          type: "imaging",
                          title: study.title,
                          date: study.study_date,
                          modality: study.modality,
                          body_part: study.body_part,
                        })
                      }
                      locale={locale}
                      previewLabel={t("caseStudyNew.quickPreview")}
                    />
                  ))}
                  {filteredDocuments.length === 0 && filteredImaging.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      <p>{t("caseStudyNew.noRecordsFound")}</p>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="documents" className="space-y-2 mt-0">
                  {filteredDocuments.map((doc) => (
                    <RecordItem
                      key={doc.id}
                      id={doc.id}
                      title={doc.title}
                      subtitle={doc.hospital_name || doc.doctor_name || ""}
                      date={doc.document_date}
                      type="document"
                      isSelected={isRecordSelected(doc.id)}
                      onSelect={(selected) =>
                        handleSelectRecord(
                          { id: doc.id, title: doc.title, date: doc.document_date },
                          "document",
                          selected
                        )
                      }
                      onPreview={() =>
                        setPreviewRecord({
                          id: doc.id,
                          type: "document",
                          title: doc.title,
                          date: doc.document_date,
                          hospital_name: doc.hospital_name,
                          doctor_name: doc.doctor_name,
                          ai_summary: doc.ai_summary,
                        })
                      }
                      locale={locale}
                      previewLabel={t("caseStudyNew.quickPreview")}
                    />
                  ))}
                  {filteredDocuments.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      <p>{t("caseStudyNew.noDocumentsFound")}</p>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="imaging" className="space-y-2 mt-0">
                  {filteredImaging.map((study) => (
                    <RecordItem
                      key={study.id}
                      id={study.id}
                      title={study.title}
                      subtitle={`${study.modality}${study.body_part ? ` - ${study.body_part}` : ""}`}
                      date={study.study_date}
                      type="imaging"
                      isSelected={isRecordSelected(study.id)}
                      onSelect={(selected) =>
                        handleSelectRecord(
                          { id: study.id, title: study.title, date: study.study_date },
                          "imaging",
                          selected
                        )
                      }
                      onPreview={() =>
                        setPreviewRecord({
                          id: study.id,
                          type: "imaging",
                          title: study.title,
                          date: study.study_date,
                          modality: study.modality,
                          body_part: study.body_part,
                        })
                      }
                      locale={locale}
                      previewLabel={t("caseStudyNew.quickPreview")}
                    />
                  ))}
                  {filteredImaging.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      <p>{t("caseStudyNew.noImagingFound")}</p>
                    </div>
                  )}
                </TabsContent>
              </ScrollArea>
            </Tabs>
          </CardContent>
        </Card>

        {/* Right: Form & Selected Records */}
        <div className="space-y-6">
          {/* Case Study Form */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle>{t("caseStudyNew.details")}</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                ref={formRef}
                onSubmit={handleSubmit}
                className="space-y-4"
              >
                {/* Profile */}
                <div className="space-y-2">
                  <Label htmlFor="profileId">
                    {t("caseStudyNew.patientProfile")} <span className="text-destructive">*</span>
                  </Label>
                  <Select
                    name="profileId"
                    value={formData.profileId}
                    onValueChange={(value) =>
                      setFormData((prev) => ({ ...prev, profileId: value }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("caseStudyNew.selectProfile")} />
                    </SelectTrigger>
                    <SelectContent>
                      {profiles.map((profile) => (
                        <SelectItem key={profile.id} value={profile.id}>
                          {profile.first_name} {profile.last_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {state && !state.success && state.error?.profileId && (
                    <p className="text-sm text-destructive">
                      {state.error.profileId[0]}
                    </p>
                  )}
                </div>

                {/* Title */}
                <div className="space-y-2">
                  <Label htmlFor="title">
                    {t("caseStudyNew.titleLabel")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="title"
                    name="title"
                    placeholder={t("caseStudyNew.titlePlaceholder")}
                    value={formData.title}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, title: e.target.value }))
                    }
                    required
                  />
                  {state && !state.success && state.error?.title && (
                    <p className="text-sm text-destructive">
                      {state.error.title[0]}
                    </p>
                  )}
                </div>

                {/* Patient Display Name */}
                <div className="space-y-2">
                  <Label htmlFor="patientDisplayName">
                    {t("caseStudyNew.patientDisplayName")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="patientDisplayName"
                    name="patientDisplayName"
                    placeholder={t("caseStudyNew.patientDisplayNamePlaceholder")}
                    value={formData.patientDisplayName}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        patientDisplayName: e.target.value,
                      }))
                    }
                    required
                  />
                  {state && !state.success && state.error?.patientDisplayName && (
                    <p className="text-sm text-destructive">
                      {state.error.patientDisplayName[0]}
                    </p>
                  )}
                </div>

                {/* Description */}
                <div className="space-y-2">
                  <Label htmlFor="description">{t("caseStudyNew.description")}</Label>
                  <Textarea
                    id="description"
                    name="description"
                    placeholder={t("caseStudyNew.descriptionPlaceholder")}
                    rows={3}
                    value={formData.description}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                  />
                </div>

                {/* Chief Complaint */}
                <div className="space-y-2">
                  <Label htmlFor="chiefComplaint">{t("caseStudyNew.chiefComplaint")}</Label>
                  <Input
                    id="chiefComplaint"
                    name="chiefComplaint"
                    placeholder={t("caseStudyNew.chiefComplaintPlaceholder")}
                    value={formData.chiefComplaint}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        chiefComplaint: e.target.value,
                      }))
                    }
                  />
                </div>

                {/* History Summary */}
                <div className="space-y-2">
                  <Label htmlFor="historySummary">{t("caseStudyNew.historySummary")}</Label>
                  <Textarea
                    id="historySummary"
                    name="historySummary"
                    placeholder={t("caseStudyNew.historySummaryPlaceholder")}
                    rows={2}
                    value={formData.historySummary}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        historySummary: e.target.value,
                      }))
                    }
                  />
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Selected Records */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between">
                <CardTitle>{t("caseStudyNew.selectedRecords")}</CardTitle>
                <Badge variant="secondary">
                  {t("caseStudyNew.selectedCount").replace("{count}", String(selectedRecords.length))}
                </Badge>
              </div>
              <CardDescription>
                {t("caseStudyNew.dragToReorder")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {selectedRecords.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground">
                  <p className="text-sm">{t("caseStudyNew.noRecordsSelected")}</p>
                  <p className="text-xs mt-1">
                    {t("caseStudyNew.selectFromLeft")}
                  </p>
                </div>
              ) : (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={selectedRecords.map((r) => r.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-2">
                      {selectedRecords.map((record) => (
                        <SortableRecord
                          key={record.id}
                          record={record}
                          onRemove={() =>
                            setSelectedRecords((prev) =>
                              prev.filter((r) => r.id !== record.id)
                            )
                          }
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </CardContent>
          </Card>

          {/* Actions */}
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1"
              asChild
            >
              <Link href="/dashboard/case-studies">{t("common.cancel")}</Link>
            </Button>
            <Button
              type="submit"
              className="flex-1"
              disabled={isPending || !formData.title || !formData.patientDisplayName}
              onClick={() => formRef.current?.requestSubmit()}
            >
              {isPending ? (
                <>
                  <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                  {t("caseStudyNew.creating")}
                </>
              ) : (
                t("caseStudyNew.createCaseStudy")
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Quick Preview Modal */}
      <RecordPreviewModal
        record={previewRecord}
        isOpen={previewRecord !== null}
        onClose={() => setPreviewRecord(null)}
        t={t}
        locale={locale}
      />
    </div>
  );
}

// Record item component for selection
function RecordItem({
  id: _id,
  title,
  subtitle,
  date,
  type,
  isSelected,
  onSelect,
  onPreview,
  locale = "en",
  previewLabel = "Preview",
}: {
  id: string;
  title: string;
  subtitle: string;
  date: string | null;
  type: "document" | "imaging";
  isSelected: boolean;
  onSelect: (selected: boolean) => void;
  onPreview: () => void;
  locale?: string;
  previewLabel?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors group",
        isSelected
          ? "bg-primary/5 border-primary"
          : "hover:bg-muted/50"
      )}
      onClick={() => onSelect(!isSelected)}
    >
      <Checkbox
        checked={isSelected}
        onCheckedChange={onSelect}
        onClick={(e) => e.stopPropagation()}
      />
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        {type === "document" ? (
          <IconFileDescription className="h-4 w-4" />
        ) : (
          <IconPhoto className="h-4 w-4" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{title}</p>
        {subtitle && (
          <p className="text-xs text-muted-foreground truncate">{subtitle}</p>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
        onClick={(e) => {
          e.stopPropagation();
          onPreview();
        }}
        title={previewLabel}
      >
        <IconEye className="h-4 w-4" />
        <span className="sr-only">{previewLabel}</span>
      </Button>
      {date && (
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {formatDate(date, locale)}
        </span>
      )}
      {isSelected && (
        <IconCheck className="h-4 w-4 text-primary shrink-0" />
      )}
    </div>
  );
}
