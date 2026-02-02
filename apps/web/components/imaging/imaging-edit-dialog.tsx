"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { toast } from "sonner";
import {
  IconRadar,
  IconDeviceFloppy,
  IconTrash,
  IconAlertTriangle,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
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
  const router = useRouter();
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);
  const formRef = React.useRef<HTMLFormElement>(null);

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
      toast.success("Imaging record updated");
      onOpenChange(false);
      router.refresh();
    } else if (state && !state.success) {
      handledStateRef.current = state;
      if (state.error?._form) {
        toast.error(state.error._form[0]);
      } else if (state.error?.title) {
        toast.error(state.error.title[0]);
      } else {
        toast.error("Failed to update imaging record");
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
        toast.success("Imaging record deleted");
        onOpenChange(false);
        router.push("/dashboard/imaging");
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to delete imaging record");
      }
    } catch {
      toast.error("An error occurred while deleting");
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
                <IconRadar className="h-5 w-5 text-primary" />
              </div>
              Edit Imaging Record
            </SheetTitle>
            <SheetDescription>
              Update the imaging record metadata.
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
                  Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="title"
                  name="title"
                  defaultValue={study.title}
                  placeholder="Study title"
                  required
                />
                {state && !state.success && state.error?.title && (
                  <p className="text-sm text-destructive">{state.error.title[0]}</p>
                )}
              </div>

              {/* Study Date and Body Part */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="studyDate">Study Date</Label>
                  <Input
                    id="studyDate"
                    name="studyDate"
                    type="date"
                    defaultValue={formatDateForInput(study.study_date)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bodyPart">Body Part</Label>
                  <Input
                    id="bodyPart"
                    name="bodyPart"
                    defaultValue={study.body_part ?? ""}
                    placeholder="e.g., Chest, Head, Spine"
                  />
                </div>
              </div>

              {/* Danger Zone */}
              <div className="pt-4">
                <Separator className="mb-4" />
                <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-destructive">
                    <IconAlertTriangle className="h-4 w-4" />
                    <span className="text-sm font-medium">Danger Zone</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Permanently delete this imaging record and all associated data.
                    This action cannot be undone.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-destructive border-destructive/30 hover:bg-destructive hover:text-destructive-foreground"
                    onClick={() => setShowDeleteConfirm(true)}
                    disabled={isDeleting}
                  >
                    <IconTrash className="mr-2 h-4 w-4" />
                    Delete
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
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="flex-1 sm:flex-none"
                onClick={() => formRef.current?.requestSubmit()}
              >
                {isPending ? (
                  "Saving..."
                ) : (
                  <>
                    <IconDeviceFloppy className="mr-2 h-4 w-4" />
                    Save Changes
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
        title="Delete imaging record?"
        description="Are you sure you want to delete this imaging record? All associated series and images will be permanently removed. This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleDelete}
        isLoading={isDeleting}
      />
    </>
  );
}
