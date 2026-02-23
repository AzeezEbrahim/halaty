"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { toast } from "sonner";
import {
  IconRadioactive,
  IconDeviceFloppy,
  IconTrash,
  IconAlertTriangle,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { DatePicker } from "@workspace/ui/components/date-picker";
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
import { updateImagingStudy, deleteImagingStudy } from "@/lib/actions/imaging";
import type { ImagingStudyWithDetails } from "@/lib/queries/imaging";
import { useLocale } from "@/components/providers/locale-provider";

interface ImagingEditDialogProps {
  study: ImagingStudyWithDetails;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ImagingEditDialog({
  study,
  open,
  onOpenChange,
}: ImagingEditDialogProps) {
  const { t } = useLocale();
  const router = useRouter();
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);
  const formRef = React.useRef<HTMLFormElement>(null);
  const [studyDate, setStudyDate] = React.useState<string>("");

  // Initialize study date when study changes
  React.useEffect(() => {
    setStudyDate(formatDateForInput(study.study_date));
  }, [study.study_date]);

  // Create action with study ID bound
  const updateStudyWithId = React.useMemo(
    () => updateImagingStudy.bind(null, study.id),
    [study.id]
  );
  const [state, formAction, isPending] = useActionState(updateStudyWithId, null);

  // Track if we've handled the current state to prevent duplicate toasts
  const handledStateRef = React.useRef<typeof state>(null);

  // Handle form submission result
  React.useEffect(() => {
    // Skip if we've already handled this exact state
    if (state === handledStateRef.current) return;

    if (state?.success) {
      handledStateRef.current = state;
      toast.success(t("imagingEdit.updateSuccess"));
      onOpenChange(false);
      router.refresh();
    } else if (state && !state.success) {
      handledStateRef.current = state;
      if (state.error?._form) {
        toast.error(state.error._form[0]);
      } else if (state.error?.title) {
        toast.error(state.error.title[0]);
      } else {
        toast.error(t("imagingEdit.updateFailed"));
      }
    }
  }, [state, router, onOpenChange]);

  // Reset form when dialog closes
  React.useEffect(() => {
    if (!open) {
      handledStateRef.current = null;
      if (formRef.current) {
        formRef.current.reset();
      }
    }
  }, [open]);

  const formatDateForInput = (dateString: string | null): string => {
    if (!dateString) return "";
    return dateString.split("T")[0] ?? "";
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteImagingStudy(study.id);
      if (result.success) {
        toast.success(t("imagingEdit.deleteSuccess"));
        onOpenChange(false);
        router.push("/dashboard/imaging");
      } else {
        toast.error(result.error?._form?.[0] ?? t("imagingEdit.deleteFailed"));
      }
    } catch {
      toast.error(t("imagingEdit.deleteFailed"));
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
                <IconRadioactive className="h-5 w-5 text-primary" />
              </div>
              {t("imagingEdit.title")}
            </SheetTitle>
            <SheetDescription>
              {t("imagingEdit.description")}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto">
            <form
              ref={formRef}
              action={formAction}
              className="px-6 py-5 space-y-5"
              key={`${study.id}-${study.title}-${study.study_date}-${study.body_part}`}
            >
              {/* Hidden input for studyId as fallback */}
              <input type="hidden" name="studyId" value={study.id} />

              {/* Title (required) */}
              <div className="space-y-2">
                <Label htmlFor="title">
                  {t("imagingEdit.titleLabel")} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="title"
                  name="title"
                  defaultValue={study.title}
                  placeholder={t("imagingEdit.titlePlaceholder")}
                  required
                />
                {state && !state.success && state.error?.title && (
                  <p className="text-sm text-destructive">{state.error.title[0]}</p>
                )}
              </div>

              {/* Study Date and Body Part */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="studyDate">{t("imagingEdit.studyDateLabel")}</Label>
                  <DatePicker
                    id="studyDate"
                    name="studyDate"
                    value={studyDate}
                    onChange={setStudyDate}
                    placeholder={t("imagingEdit.selectDate")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bodyPart">{t("imagingEdit.bodyPartLabel")}</Label>
                  <Input
                    id="bodyPart"
                    name="bodyPart"
                    defaultValue={study.body_part ?? ""}
                    placeholder={t("imagingEdit.bodyPartPlaceholder")}
                  />
                </div>
              </div>

              {/* Danger Zone */}
              <div className="pt-4">
                <Separator className="mb-4" />
                <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-destructive">
                    <IconAlertTriangle className="h-4 w-4" />
                    <span className="text-sm font-medium">{t("imagingEdit.dangerZone")}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {t("imagingEdit.dangerDesc")}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-destructive border-destructive/30 hover:bg-destructive hover:text-destructive-foreground"
                    onClick={() => setShowDeleteConfirm(true)}
                    disabled={isDeleting}
                  >
                    <IconTrash className="me-2 h-4 w-4" />
                    {t("imagingEdit.delete")}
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
                {t("imagingEdit.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="flex-1 sm:flex-none"
                onClick={() => formRef.current?.requestSubmit()}
              >
                {isPending ? (
                  t("imagingEdit.saving")
                ) : (
                  <>
                    <IconDeviceFloppy className="me-2 h-4 w-4" />
                    {t("imagingEdit.saveChanges")}
                  </>
                )}
              </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title={t("imagingEdit.deleteTitle")}
        description={t("imagingEdit.deleteDesc")}
        confirmLabel={t("imagingEdit.delete")}
        variant="destructive"
        onConfirm={handleDelete}
        isLoading={isDeleting}
      />
    </>
  );
}
