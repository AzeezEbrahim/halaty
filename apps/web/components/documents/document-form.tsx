"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { toast } from "sonner";
import {
  IconFile,
  IconDeviceFloppy,
  IconTrash,
  IconAlertTriangle,
  IconLoader2,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { DatePicker } from "@workspace/ui/components/date-picker";
import { Textarea } from "@workspace/ui/components/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/sheet";
import { Separator } from "@workspace/ui/components/separator";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { updateDocument, deleteDocument, getDocumentDeletionImpact } from "@/lib/actions/documents";
import type { Document } from "@/lib/queries/documents";
import { useLocale } from "@/components/providers/locale-provider";

interface DocumentEditDialogProps {
  document: Document;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function formatDateForInput(dateString: string | null): string {
  if (!dateString) return "";
  return dateString.split("T")[0] ?? "";
}

export function DocumentEditDialog({
  document,
  open,
  onOpenChange,
}: DocumentEditDialogProps) {
  const { t } = useLocale();
  const router = useRouter();
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);
  const [isLoadingImpact, setIsLoadingImpact] = React.useState(false);
  const [deletionImpact, setDeletionImpact] = React.useState<{
    labResultsCount: number;
    caseStudiesAffected: Array<{ id: string; title: string; willBeEmpty: boolean; hasActiveShares: boolean }>;
  } | null>(null);
  const formRef = React.useRef<HTMLFormElement>(null);
  const [documentDate, setDocumentDate] = React.useState("");

  // Initialize date when document changes
  React.useEffect(() => {
    setDocumentDate(formatDateForInput(document.document_date));
  }, [document.document_date]);

  // Create action with document ID bound
  const updateDocumentWithId = React.useMemo(
    () => updateDocument.bind(null, document.id),
    [document.id]
  );
  const [state, formAction, isPending] = useActionState(updateDocumentWithId, null);

  // Track if we've handled the current state to prevent duplicate toasts
  const handledStateRef = React.useRef<typeof state>(null);

  // Handle form submission result
  React.useEffect(() => {
    if (state === handledStateRef.current) return;

    if (state?.success) {
      handledStateRef.current = state;
      toast.success(t("documentEdit.updateSuccess"));
      onOpenChange(false);
      router.refresh();
    } else if (state && !state.success) {
      handledStateRef.current = state;
      if (state.error?._form) {
        toast.error(state.error._form[0]);
      } else if (state.error?.title) {
        toast.error(state.error.title[0]);
      } else {
        toast.error(t("documentEdit.updateFailed"));
      }
    }
  }, [state, router, onOpenChange, t]);

  // Reset form when dialog closes
  React.useEffect(() => {
    if (!open) {
      handledStateRef.current = null;
      setDeletionImpact(null);
      if (formRef.current) {
        formRef.current.reset();
      }
    }
  }, [open]);

  const handleDeleteClick = async () => {
    setIsLoadingImpact(true);
    setShowDeleteConfirm(true);
    try {
      const impact = await getDocumentDeletionImpact(document.id);
      setDeletionImpact(impact);
    } catch {
      setDeletionImpact(null);
    } finally {
      setIsLoadingImpact(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteDocument(document.id);
      if (result.success) {
        toast.success(t("documents.deleteSuccess"));
        onOpenChange(false);
        router.push("/dashboard/documents");
      } else {
        toast.error(result.error?._form?.[0] ?? t("documents.deleteFailed"));
      }
    } catch {
      toast.error(t("errors.deleteError"));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="sm:max-w-lg w-full p-0 flex flex-col h-full overflow-hidden"
        >
          <SheetHeader className="px-6 pt-6 pb-4 border-b bg-muted/30 flex-shrink-0">
            <SheetTitle className="flex items-center gap-2 text-lg">
              <div className="flex items-center justify-center h-9 w-9 rounded-full bg-primary/10">
                <IconFile className="h-5 w-5 text-primary" />
              </div>
              {t("documentEdit.title")}
            </SheetTitle>
            <SheetDescription>
              {t("documentEdit.description")}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto">
            <form
              ref={formRef}
              action={formAction}
              className="px-6 py-5 space-y-5"
              key={`${document.id}-${document.title}-${document.document_date}`}
            >
              {/* Title (required) */}
              <div className="space-y-2">
                <Label htmlFor="title">
                  {t("documentEdit.titleLabel")} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="title"
                  name="title"
                  defaultValue={document.title}
                  placeholder={t("documentEdit.titlePlaceholder")}
                  required
                />
                {state && !state.success && state.error?.title && (
                  <p className="text-sm text-destructive">{state.error.title[0]}</p>
                )}
              </div>

              {/* Document Date and Hospital */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="documentDate">{t("documentEdit.documentDateLabel")}</Label>
                  <DatePicker
                    id="documentDate"
                    name="documentDate"
                    value={documentDate}
                    onChange={setDocumentDate}
                    placeholder={t("documentEdit.selectDate")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="hospitalName">{t("documentEdit.hospitalLabel")}</Label>
                  <Input
                    id="hospitalName"
                    name="hospitalName"
                    defaultValue={document.hospital_name ?? ""}
                    placeholder={t("documentEdit.hospitalPlaceholder")}
                  />
                </div>
              </div>

              {/* Doctor Name */}
              <div className="space-y-2">
                <Label htmlFor="doctorName">{t("documentEdit.doctorLabel")}</Label>
                <Input
                  id="doctorName"
                  name="doctorName"
                  defaultValue={document.doctor_name ?? ""}
                  placeholder={t("documentEdit.doctorPlaceholder")}
                />
              </div>

              {/* Tags */}
              <div className="space-y-2">
                <Label htmlFor="tags">{t("documentEdit.tagsLabel")}</Label>
                <Input
                  id="tags"
                  name="tags"
                  defaultValue={document.tags?.join(", ") ?? ""}
                  placeholder={t("documentEdit.tagsPlaceholder")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("documentEdit.tagsHint")}
                </p>
              </div>

              {/* Notes */}
              <div className="space-y-2">
                <Label htmlFor="notes">{t("documentEdit.notesLabel")}</Label>
                <Textarea
                  id="notes"
                  name="notes"
                  defaultValue={document.notes ?? ""}
                  rows={4}
                  placeholder={t("documentEdit.notesPlaceholder")}
                />
              </div>

              {/* Danger Zone */}
              <div className="pt-4">
                <Separator className="mb-4" />
                <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-destructive">
                    <IconAlertTriangle className="h-4 w-4" />
                    <span className="text-sm font-medium">{t("documentEdit.dangerZone")}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {t("documentEdit.dangerDesc")}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-destructive border-destructive/30 hover:bg-destructive hover:text-destructive-foreground"
                    onClick={handleDeleteClick}
                    disabled={isDeleting || isLoadingImpact}
                  >
                    <IconTrash className="me-2 h-4 w-4" />
                    {t("documentEdit.delete")}
                  </Button>
                </div>
              </div>

              {/* Spacer for footer */}
              <div className="h-4" />
            </form>
          </div>

          <SheetFooter className="px-6 py-4 border-t bg-muted/30 flex-shrink-0">
            <div className="flex gap-3 w-full sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="flex-1 sm:flex-none"
              >
                {t("documentEdit.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="flex-1 sm:flex-none"
                onClick={() => formRef.current?.requestSubmit()}
              >
                {isPending ? (
                  t("documentEdit.saving")
                ) : (
                  <>
                    <IconDeviceFloppy className="me-2 h-4 w-4" />
                    {t("documentEdit.saveChanges")}
                  </>
                )}
              </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={(open) => {
          setShowDeleteConfirm(open);
          if (!open) {
            setDeletionImpact(null);
          }
        }}
        title={t("documents.deleteTitle")}
        description={
          isLoadingImpact ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <IconLoader2 className="h-4 w-4 animate-spin" />
              {t("documentDetail.checkingImpact")}
            </div>
          ) : deletionImpact && (deletionImpact.labResultsCount > 0 || deletionImpact.caseStudiesAffected.length > 0) ? (
            <div className="space-y-3">
              <p>{t("documentDetail.deleteWill")}</p>
              <ul className="list-disc ps-4 space-y-1 text-sm">
                {deletionImpact.labResultsCount > 0 && (
                  <li>
                    {t("documentDetail.deleteLabResults").replace("{count}", String(deletionImpact.labResultsCount))}
                  </li>
                )}
                {deletionImpact.caseStudiesAffected.length > 0 && (
                  <li>
                    {t("documentDetail.removeFromCaseStudies").replace("{count}", String(deletionImpact.caseStudiesAffected.length))}
                    <ul className="ms-4 mt-1 space-y-0.5 text-muted-foreground">
                      {deletionImpact.caseStudiesAffected.map((cs) => (
                        <li key={cs.id} className="flex items-center gap-1">
                          <span>&ldquo;{cs.title}&rdquo;</span>
                          {cs.willBeEmpty && cs.hasActiveShares && (
                            <span className="text-amber-600 text-xs">({t("documentDetail.sharesWillBeRevoked")})</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </li>
                )}
              </ul>
              <p className="text-destructive font-medium">{t("documentDetail.cannotUndo")}</p>
            </div>
          ) : (
            t("documents.deleteDescription")
          )
        }
        confirmLabel={t("common.delete")}
        variant="destructive"
        onConfirm={handleDelete}
        isLoading={isDeleting}
      />
    </>
  );
}
