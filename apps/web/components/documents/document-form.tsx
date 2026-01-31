"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { updateDocument } from "@/lib/actions/documents";
import type { Document } from "@/lib/queries/documents";

interface DocumentFormProps {
  document: Document;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function DocumentForm({
  document,
  onSuccess,
  onCancel,
}: DocumentFormProps) {
  const updateDocumentWithId = updateDocument.bind(null, document.id);
  const [state, formAction, isPending] = useActionState(
    updateDocumentWithId,
    null
  );

  // Handle form submission result
  React.useEffect(() => {
    if (state?.success) {
      toast.success("Document updated successfully");
      onSuccess?.();
    } else if (state?.error?._form) {
      toast.error(state.error._form[0]);
    }
  }, [state, onSuccess]);

  const formatDateForInput = (dateString: string | null): string => {
    if (!dateString) return "";
    return dateString.split("T")[0] ?? "";
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Edit Document</CardTitle>
        <CardDescription>
          Update the document metadata and details.
        </CardDescription>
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
              defaultValue={document.title}
              required
            />
            {state && !state.success && state.error?.title && (
              <p className="text-sm text-destructive">{state.error.title[0]}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="documentDate">Document Date</Label>
              <Input
                id="documentDate"
                name="documentDate"
                type="date"
                defaultValue={formatDateForInput(document.document_date)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="hospitalName">Hospital/Clinic</Label>
              <Input
                id="hospitalName"
                name="hospitalName"
                defaultValue={document.hospital_name ?? ""}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="doctorName">Doctor Name</Label>
            <Input
              id="doctorName"
              name="doctorName"
              defaultValue={document.doctor_name ?? ""}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="tags">Tags</Label>
            <Input
              id="tags"
              name="tags"
              defaultValue={document.tags?.join(", ") ?? ""}
            />
            <p className="text-xs text-muted-foreground">
              Separate multiple tags with commas
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea
              id="notes"
              name="notes"
              defaultValue={document.notes ?? ""}
              rows={4}
            />
          </div>
        </CardContent>

        <CardFooter className="flex justify-end gap-2">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving..." : "Save Changes"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
