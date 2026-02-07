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
import { updateCaseStudy, addItemToCaseStudy, removeItemFromCaseStudy, reorderCaseStudyItems } from "@/lib/actions/case-studies";
import type { Document } from "@/lib/queries/documents";
import type { ImagingStudy } from "@/lib/queries/imaging";
import type { Profile } from "@/lib/queries/profile";
import { useLocale } from "@/components/providers/locale-provider";
import type { CaseStudyWithItems } from "@/lib/queries/case-studies";

interface CaseStudyEditPageClientProps {
  caseStudy: CaseStudyWithItems;
  profiles: Profile[];
  documents: Document[];
  imagingStudies: ImagingStudy[];
}

interface SelectedRecord {
  id: string;
  itemId?: string; // case_study_items.id for existing items
  type: "document" | "imaging";
  title: string;
  date: string | null;
}

// Sortable item component for selected records
function SortableRecord({
  record,
  onRemove,
  isRemoving,
}: {
  record: SelectedRecord;
  onRemove: () => void;
  isRemoving: boolean;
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
        disabled={isRemoving}
      >
        {isRemoving ? (
          <IconLoader2 className="h-4 w-4 animate-spin" />
        ) : (
          <IconX className="h-4 w-4" />
        )}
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

export function CaseStudyEditPageClient({
  caseStudy,
  profiles: _profiles,
  documents,
  imagingStudies,
}: CaseStudyEditPageClientProps) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const formRef = React.useRef<HTMLFormElement>(null);

  // Form state
  const [formData, setFormData] = React.useState({
    title: caseStudy.title,
    description: caseStudy.description || "",
    patientDisplayName: caseStudy.patient_display_name,
    chiefComplaint: caseStudy.chief_complaint || "",
    historySummary: caseStudy.history_summary || "",
  });

  // Selected records - initialize from existing items
  const [selectedRecords, setSelectedRecords] = React.useState<SelectedRecord[]>(() => {
    return caseStudy.items.map((item) => ({
      id: item.document_id || item.imaging_study_id || item.id,
      itemId: item.id,
      type: item.document_id ? "document" : "imaging",
      title: item.document?.title || item.imaging_study?.title || "Unknown",
      date: item.document?.document_date || item.imaging_study?.study_date || null,
    }));
  });

  // Search
  const [searchQuery, setSearchQuery] = React.useState("");

  // Item operation states
  const [addingItem, setAddingItem] = React.useState<string | null>(null);
  const [removingItem, setRemovingItem] = React.useState<string | null>(null);

  // Action state
  const boundUpdateAction = React.useMemo(
    () => updateCaseStudy.bind(null, caseStudy.id),
    [caseStudy.id]
  );
  const [state, formAction, isPending] = useActionState(boundUpdateAction, null);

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
      toast.success(t("caseStudyEdit.updateSuccess"));
      router.push(`/dashboard/case-studies/${caseStudy.id}`);
    } else if (state && !state.success && state.error?._form) {
      toast.error(state.error._form[0]);
    }
  }, [state, router, caseStudy.id, t]);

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
  const handleSelectRecord = async (
    record: { id: string; title: string; date: string | null },
    type: "document" | "imaging",
    selected: boolean
  ) => {
    if (selected) {
      // Add item to case study
      setAddingItem(record.id);
      try {
        const result = await addItemToCaseStudy(caseStudy.id, record.id, type);
        if (result.success) {
          setSelectedRecords((prev) => [
            ...prev,
            {
              id: record.id,
              itemId: result.data?.itemId,
              type,
              title: record.title,
              date: record.date,
            },
          ]);
        } else {
          toast.error(result.error?._form?.[0] ?? t("caseStudyEdit.addItemFailed"));
        }
      } catch {
        toast.error(t("caseStudyEdit.addItemFailed"));
      } finally {
        setAddingItem(null);
      }
    } else {
      // Find the item to remove
      const itemToRemove = selectedRecords.find((r) => r.id === record.id);
      if (itemToRemove?.itemId) {
        setRemovingItem(record.id);
        try {
          const result = await removeItemFromCaseStudy(caseStudy.id, itemToRemove.itemId);
          if (result.success) {
            setSelectedRecords((prev) => prev.filter((r) => r.id !== record.id));
          } else {
            toast.error(result.error?._form?.[0] ?? t("caseStudyEdit.removeItemFailed"));
          }
        } catch {
          toast.error(t("caseStudyEdit.removeItemFailed"));
        } finally {
          setRemovingItem(null);
        }
      }
    }
  };

  // Handle removing record from list
  const handleRemoveRecord = async (recordId: string) => {
    const itemToRemove = selectedRecords.find((r) => r.id === recordId);
    if (itemToRemove?.itemId) {
      setRemovingItem(recordId);
      try {
        const result = await removeItemFromCaseStudy(caseStudy.id, itemToRemove.itemId);
        if (result.success) {
          setSelectedRecords((prev) => prev.filter((r) => r.id !== recordId));
        } else {
          toast.error(result.error?._form?.[0] ?? t("caseStudyEdit.removeItemFailed"));
        }
      } catch {
        toast.error(t("caseStudyEdit.removeItemFailed"));
      } finally {
        setRemovingItem(null);
      }
    }
  };

  // Handle drag end
  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldItems = [...selectedRecords];
      const oldIndex = oldItems.findIndex((i) => i.id === active.id);
      const newIndex = oldItems.findIndex((i) => i.id === over.id);
      const newItems = arrayMove(oldItems, oldIndex, newIndex);

      // Optimistically update UI
      setSelectedRecords(newItems);

      // Persist reorder to backend
      const itemIds = newItems
        .filter((r) => r.itemId)
        .map((r) => r.itemId as string);

      if (itemIds.length > 0) {
        try {
          const result = await reorderCaseStudyItems(caseStudy.id, itemIds);
          if (!result.success) {
            // Revert on error
            setSelectedRecords(oldItems);
            toast.error(result.error?._form?.[0] ?? t("caseStudyEdit.reorderFailed"));
          }
        } catch {
          setSelectedRecords(oldItems);
          toast.error(t("caseStudyEdit.reorderFailed"));
        }
      }
    }
  };

  const isRecordSelected = (id: string) =>
    selectedRecords.some((r) => r.id === id);

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href={`/dashboard/case-studies/${caseStudy.id}`}>
            <IconArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
            <span className="sr-only">Back</span>
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <IconFolder className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">{t("caseStudyEdit.title")}</h1>
            <p className="text-sm text-muted-foreground">
              {t("caseStudyEdit.subtitle")}
            </p>
          </div>
        </div>
      </div>

      {/* Two-column layout */}
      <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
        {/* Left: Record Selection */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>{t("caseStudyEdit.selectRecords")}</CardTitle>
            <CardDescription>
              {t("caseStudyEdit.selectRecordsDesc")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Search */}
            <div className="relative">
              <IconSearch className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t("caseStudyEdit.searchPlaceholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="ps-9"
              />
            </div>

            {/* Tabs */}
            <Tabs defaultValue="all">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="all">
                  {t("caseStudyEdit.tabs.all")} ({documents.length + imagingStudies.length})
                </TabsTrigger>
                <TabsTrigger value="documents">
                  {t("caseStudyEdit.tabs.documents")} ({documents.length})
                </TabsTrigger>
                <TabsTrigger value="imaging">
                  {t("caseStudyEdit.tabs.imaging")} ({imagingStudies.length})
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
                      isLoading={addingItem === doc.id || removingItem === doc.id}
                      onSelect={(selected) =>
                        handleSelectRecord(
                          { id: doc.id, title: doc.title, date: doc.document_date },
                          "document",
                          selected
                        )
                      }
                      locale={locale}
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
                      isLoading={addingItem === study.id || removingItem === study.id}
                      onSelect={(selected) =>
                        handleSelectRecord(
                          { id: study.id, title: study.title, date: study.study_date },
                          "imaging",
                          selected
                        )
                      }
                      locale={locale}
                    />
                  ))}
                  {filteredDocuments.length === 0 && filteredImaging.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      <p>{t("caseStudyEdit.noRecordsFound")}</p>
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
                      isLoading={addingItem === doc.id || removingItem === doc.id}
                      onSelect={(selected) =>
                        handleSelectRecord(
                          { id: doc.id, title: doc.title, date: doc.document_date },
                          "document",
                          selected
                        )
                      }
                      locale={locale}
                    />
                  ))}
                  {filteredDocuments.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      <p>{t("caseStudyEdit.noDocumentsFound")}</p>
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
                      isLoading={addingItem === study.id || removingItem === study.id}
                      onSelect={(selected) =>
                        handleSelectRecord(
                          { id: study.id, title: study.title, date: study.study_date },
                          "imaging",
                          selected
                        )
                      }
                      locale={locale}
                    />
                  ))}
                  {filteredImaging.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      <p>{t("caseStudyEdit.noImagingFound")}</p>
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
              <CardTitle>{t("caseStudyEdit.details")}</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                ref={formRef}
                action={formAction}
                className="space-y-4"
              >
                {/* Title */}
                <div className="space-y-2">
                  <Label htmlFor="title">
                    {t("caseStudyEdit.titleLabel")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="title"
                    name="title"
                    placeholder={t("caseStudyEdit.titlePlaceholder")}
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
                    {t("caseStudyEdit.patientDisplayName")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="patientDisplayName"
                    name="patientDisplayName"
                    placeholder={t("caseStudyEdit.patientDisplayNamePlaceholder")}
                    value={formData.patientDisplayName}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        patientDisplayName: e.target.value,
                      }))
                    }
                    required
                  />
                </div>

                {/* Description */}
                <div className="space-y-2">
                  <Label htmlFor="description">{t("caseStudyEdit.description")}</Label>
                  <Textarea
                    id="description"
                    name="description"
                    placeholder={t("caseStudyEdit.descriptionPlaceholder")}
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
                  <Label htmlFor="chiefComplaint">{t("caseStudyEdit.chiefComplaint")}</Label>
                  <Input
                    id="chiefComplaint"
                    name="chiefComplaint"
                    placeholder={t("caseStudyEdit.chiefComplaintPlaceholder")}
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
                  <Label htmlFor="historySummary">{t("caseStudyEdit.historySummary")}</Label>
                  <Textarea
                    id="historySummary"
                    name="historySummary"
                    placeholder={t("caseStudyEdit.historySummaryPlaceholder")}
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
                <CardTitle>{t("caseStudyEdit.selectedRecords")}</CardTitle>
                <Badge variant="secondary">
                  {t("caseStudyEdit.selectedCount").replace("{count}", String(selectedRecords.length))}
                </Badge>
              </div>
              <CardDescription>
                {t("caseStudyEdit.dragToReorder")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {selectedRecords.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground">
                  <p className="text-sm">{t("caseStudyEdit.noRecordsSelected")}</p>
                  <p className="text-xs mt-1">
                    {t("caseStudyEdit.selectFromLeft")}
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
                          onRemove={() => handleRemoveRecord(record.id)}
                          isRemoving={removingItem === record.id}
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
              <Link href={`/dashboard/case-studies/${caseStudy.id}`}>{t("common.cancel")}</Link>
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
                  {t("caseStudyEdit.saving")}
                </>
              ) : (
                t("caseStudyEdit.saveChanges")
              )}
            </Button>
          </div>
        </div>
      </div>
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
  isLoading,
  onSelect,
  locale = "en",
}: {
  id: string;
  title: string;
  subtitle: string;
  date: string | null;
  type: "document" | "imaging";
  isSelected: boolean;
  isLoading: boolean;
  onSelect: (selected: boolean) => void;
  locale?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
        isSelected
          ? "bg-primary/5 border-primary"
          : "hover:bg-muted/50",
        isLoading && "opacity-50 pointer-events-none"
      )}
      onClick={() => !isLoading && onSelect(!isSelected)}
    >
      {isLoading ? (
        <IconLoader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Checkbox
          checked={isSelected}
          onCheckedChange={onSelect}
          onClick={(e) => e.stopPropagation()}
        />
      )}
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
      {date && (
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {formatDate(date, locale)}
        </span>
      )}
      {isSelected && !isLoading && (
        <IconCheck className="h-4 w-4 text-primary shrink-0" />
      )}
    </div>
  );
}
