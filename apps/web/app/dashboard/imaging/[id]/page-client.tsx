"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { toast } from "sonner";
import {
  IconPencil,
  IconTrash,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { DicomViewer } from "@/components/imaging/dicom-viewer";
import { updateImagingStudy, deleteImagingStudy } from "@/lib/actions/imaging";
import type { ImagingStudyWithDetails } from "@/lib/queries/imaging";

interface ImagingDetailClientProps {
  study: ImagingStudyWithDetails;
  instanceUrls: string[];
  isEditMode: boolean;
}

export function ImagingDetailClient({
  study,
  instanceUrls,
  isEditMode: initialEditMode,
}: ImagingDetailClientProps) {
  const router = useRouter();
  const [isEditMode, setIsEditMode] = React.useState(initialEditMode);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const updateStudyWithId = updateImagingStudy.bind(null, study.id);
  const [state, formAction, isPending] = useActionState(updateStudyWithId, null);

  // Handle form submission result
  React.useEffect(() => {
    if (state?.success) {
      toast.success("Study updated successfully");
      setIsEditMode(false);
      router.refresh();
    } else if (state && !state.success && state.error?._form) {
      toast.error(state.error._form[0]);
    }
  }, [state, router]);

  const handleDelete = async () => {
    if (!confirm("Are you sure you want to delete this imaging study? This action cannot be undone.")) {
      return;
    }

    setIsDeleting(true);
    try {
      const result = await deleteImagingStudy(study.id);
      if (result.success) {
        toast.success("Imaging study deleted successfully");
        router.push("/dashboard/imaging");
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to delete study");
      }
    } catch {
      toast.error("An error occurred while deleting the study");
    } finally {
      setIsDeleting(false);
    }
  };

  const formatDateForInput = (dateString: string | null): string => {
    if (!dateString) return "";
    return dateString.split("T")[0] ?? "";
  };

  if (isEditMode) {
    return (
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Edit Study</CardTitle>
          <CardDescription>Update the study metadata.</CardDescription>
        </CardHeader>
        <form action={formAction}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">
                Title <span className="text-destructive">*</span>
              </Label>
              <Input
                id="title"
                name="title"
                defaultValue={study.title}
                required
              />
              {state && !state.success && state.error?.title && (
                <p className="text-sm text-destructive">{state.error.title[0]}</p>
              )}
            </div>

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
          </CardContent>

          <CardFooter className="flex justify-between">
            <Button
              type="button"
              variant="outline"
              className="text-destructive hover:text-destructive"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              <IconTrash className="mr-2 h-4 w-4" />
              {isDeleting ? "Deleting..." : "Delete Study"}
            </Button>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditMode(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </CardFooter>
        </form>
      </Card>
    );
  }

  // View mode - show DICOM viewer
  return (
    <div className="min-h-[600px] rounded-lg overflow-hidden bg-black">
      <DicomViewer fileUrls={instanceUrls} className="h-full" />
    </div>
  );
}
