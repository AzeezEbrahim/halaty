"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  IconArrowLeft,
  IconFolder,
  IconFileDescription,
  IconPhoto,
  IconPill,
  IconPencil,
  IconTrash,
  IconShare,
  IconCopy,
  IconLink,
  IconLinkOff,
  IconExternalLink,
  IconDotsVertical,
  IconEye,
  IconLoader2,
  IconCalendar,
  IconMicrophone,
  IconUser,
  IconCheck,
  IconX,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { deleteCaseStudy, duplicateCaseStudy } from "@/lib/actions/case-studies";
import { revokeShare } from "@/lib/actions/shares";
import { useLocale } from "@/components/providers/locale-provider";
import type { CaseStudyWithDetails } from "@/lib/queries/case-studies";
import type { ProfileVisibility } from "@workspace/types/schemas";

interface VoiceNoteInfo {
  id: string;
  title: string;
  durationSeconds: number | null;
}

interface CaseStudyDetailPageClientProps {
  caseStudy: CaseStudyWithDetails;
  authUserId: string;
  voiceNote: VoiceNoteInfo | null;
  profileVisibility: ProfileVisibility | null;
}

type CaseStudyItem = CaseStudyWithDetails["items"][number];
type MedicationCaseStudyItem = CaseStudyItem & {
  medication: NonNullable<CaseStudyItem["medication"]>;
};

function hasMedication(item: CaseStudyItem): item is MedicationCaseStudyItem {
  return item.medication != null;
}

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getShareStatusInfo(share: CaseStudyWithDetails["shares"][0], t: (key: string) => string) {
  const now = new Date();
  const isExpired = share.expires_at && new Date(share.expires_at) < now;

  if (share.status === "revoked") {
    return {
      label: t("caseStudyDetail.shareStatus.revoked"),
      variant: "outline" as const,
      icon: IconLinkOff,
    };
  }
  if (isExpired) {
    return {
      label: t("caseStudyDetail.shareStatus.expired"),
      variant: "secondary" as const,
      icon: IconLinkOff,
    };
  }
  return {
    label: t("caseStudyDetail.shareStatus.active"),
    variant: "default" as const,
    icon: IconLink,
  };
}

export function CaseStudyDetailPageClient({
  caseStudy,
  authUserId,
  voiceNote,
  profileVisibility,
}: CaseStudyDetailPageClientProps) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [isDuplicating, setIsDuplicating] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const [revokingShareId, setRevokingShareId] = React.useState<string | null>(null);

  // Suppress unused variable warning - authUserId may be used in future
  void authUserId;

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteCaseStudy(caseStudy.id);
      if (result.success) {
        toast.success(t("caseStudies.deleteSuccess"));
        router.push("/dashboard/case-studies");
      } else {
        toast.error(result.error?._form?.[0] ?? t("caseStudies.deleteFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDuplicate = async () => {
    setIsDuplicating(true);
    try {
      const result = await duplicateCaseStudy(caseStudy.id);
      if (result.success) {
        toast.success(t("caseStudies.duplicateSuccess"));
        router.push(`/dashboard/case-studies/${result.data?.caseStudyId}`);
      } else {
        toast.error(result.error?._form?.[0] ?? t("caseStudies.duplicateFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsDuplicating(false);
    }
  };

  const handleRevokeShare = async (shareId: string) => {
    setRevokingShareId(shareId);
    try {
      const result = await revokeShare(shareId);
      if (result.success) {
        toast.success(t("shares.revokeSuccess"));
        router.refresh();
      } else {
        toast.error(result.error?._form?.[0] ?? t("shares.revokeFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setRevokingShareId(null);
    }
  };

  const handleCopyLink = (shortCode: string) => {
    const link = `${window.location.origin}/s/${shortCode}`;
    navigator.clipboard.writeText(link);
    toast.success(t("shares.linkCopied"));
  };

  // Count active shares
  const activeSharesCount = caseStudy.shares.filter((s) => {
    const now = new Date();
    const isExpired = s.expires_at && new Date(s.expires_at) < now;
    return s.status === "active" && !isExpired;
  }).length;

  // Group items by type for the included records section
  const imagingItems = caseStudy.items.filter((item) => item.imaging_study != null);
  const allDocumentItems = caseStudy.items.filter((item) => item.document != null);
  const medicationItems = caseStudy.items.filter(hasMedication);

  // Separate linked vs unlinked documents
  const linkedDocItemIds = new Set(
    allDocumentItems
      .filter((item) => item.linked_imaging_item_id != null)
      .map((item) => item.id)
  );
  const documentItems = allDocumentItems.filter((item) => !linkedDocItemIds.has(item.id));

  // Build a map: imaging item id -> linked document items
  const linkedDocsMap = new Map<string, typeof allDocumentItems>();
  for (const docItem of allDocumentItems) {
    if (docItem.linked_imaging_item_id) {
      const existing = linkedDocsMap.get(docItem.linked_imaging_item_id) ?? [];
      existing.push(docItem);
      linkedDocsMap.set(docItem.linked_imaging_item_id, existing);
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/dashboard/case-studies">
              <IconArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
              <span className="sr-only">{t("common.back")}</span>
            </Link>
          </Button>
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <IconFolder className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold">{caseStudy.title}</h1>
              <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
                <span className="flex items-center gap-1">
                  <IconCalendar className="h-3.5 w-3.5" />
                  {formatDate(caseStudy.created_at, locale)}
                </span>
                {activeSharesCount > 0 && (
                  <Badge variant="default" className="text-xs">
                    <IconLink className="h-3 w-3 me-1" />
                    {t("caseStudyDetail.activeShares").replace("{count}", String(activeSharesCount))}
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/dashboard/shares/new?caseStudyId=${caseStudy.id}`}>
              <IconShare className="h-4 w-4 me-1" />
              {t("common.share")}
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/dashboard/case-studies/${caseStudy.id}/edit`}>
              <IconPencil className="h-4 w-4 me-1" />
              {t("common.edit")}
            </Link>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-9 w-9">
                <IconDotsVertical className="h-4 w-4" />
                <span className="sr-only">{t("common.actions")}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleDuplicate} disabled={isDuplicating}>
                {isDuplicating ? (
                  <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                ) : (
                  <IconCopy className="me-2 h-4 w-4" />
                )}
                {t("caseStudyDetail.duplicate")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setDeleteConfirmOpen(true)}
              >
                <IconTrash className="me-2 h-4 w-4" />
                {t("common.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Content */}
      <div className="grid gap-6 lg:grid-cols-[1fr_350px]">
        {/* Main content */}
        <div className="space-y-6">
          {/* Notes - only show if description exists */}
          {caseStudy.description && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>{t("caseStudyDetail.notes")}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm">{caseStudy.description}</p>
              </CardContent>
            </Card>
          )}

          {/* Included Records */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle>{t("caseStudyDetail.includedRecords")}</CardTitle>
                <Badge variant="secondary">{t("caseStudyDetail.itemsCount").replace("{count}", String(caseStudy.items.length))}</Badge>
              </div>
            </CardHeader>
            <CardContent>
              {caseStudy.items.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <p className="text-sm">{t("caseStudyDetail.noRecords")}</p>
                  <Button variant="outline" size="sm" className="mt-3" asChild>
                    <Link href={`/dashboard/case-studies/${caseStudy.id}/edit`}>
                      {t("caseStudyDetail.addRecords")}
                    </Link>
                  </Button>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Imaging Section */}
                  {imagingItems.length > 0 && (
                    <div>
                      <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2 mb-2">
                        <IconPhoto className="h-4 w-4" />
                        {t("caseStudyDetail.sectionImaging")}
                      </h3>
                      <div className="space-y-2">
                        {imagingItems.map((item) => {
                          const linkedDocs = linkedDocsMap.get(item.id) ?? [];
                          return (
                            <div key={item.id}>
                              <div className="flex items-center gap-3 p-3 rounded-lg border">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                  <IconPhoto className="h-4 w-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium truncate">
                                    {item.imaging_study?.title || t("caseStudyDetail.unknown")}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {item.imaging_study?.modality} - {formatDate(item.imaging_study?.study_date ?? null, locale)}
                                  </p>
                                </div>
                                <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                                  <Link href={`/dashboard/imaging/${item.imaging_study?.id}`}>
                                    <IconEye className="h-4 w-4" />
                                    <span className="sr-only">{t("common.view")}</span>
                                  </Link>
                                </Button>
                              </div>
                              {linkedDocs.length > 0 && (
                                <div className="ms-6 mt-1 space-y-1">
                                  {linkedDocs.map((docItem) => (
                                    <div
                                      key={docItem.id}
                                      className="flex items-center gap-2 p-2 ps-3 rounded-md border border-dashed text-sm text-muted-foreground"
                                    >
                                      <IconLink className="h-3.5 w-3.5 shrink-0" />
                                      <IconFileDescription className="h-3.5 w-3.5 shrink-0" />
                                      <span className="truncate flex-1">
                                        {docItem.document?.title || t("caseStudyDetail.unknown")}
                                      </span>
                                      <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" asChild>
                                        <Link href={`/dashboard/documents/${docItem.document?.id}`}>
                                          <IconEye className="h-3.5 w-3.5" />
                                          <span className="sr-only">{t("common.view")}</span>
                                        </Link>
                                      </Button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Documents Section */}
                  {documentItems.length > 0 && (
                    <div>
                      <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2 mb-2">
                        <IconFileDescription className="h-4 w-4" />
                        {t("caseStudyDetail.sectionDocuments")}
                      </h3>
                      <div className="space-y-2">
                        {documentItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center gap-3 p-3 rounded-lg border"
                          >
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                              <IconFileDescription className="h-4 w-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">
                                {item.document?.title || t("caseStudyDetail.unknown")}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {t("caseStudyDetail.documentType")} - {formatDate(item.document?.document_date ?? null, locale)}
                              </p>
                            </div>
                            <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                              <Link href={`/dashboard/documents/${item.document?.id}`}>
                                <IconEye className="h-4 w-4" />
                                <span className="sr-only">{t("common.view")}</span>
                              </Link>
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Medications Section */}
                  {medicationItems.length > 0 && (
                    <div>
                      <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2 mb-2">
                        <IconPill className="h-4 w-4" />
                        {t("caseStudyDetail.sectionMedications")}
                      </h3>
                      <div className="space-y-2">
                        {medicationItems.map((item) => {
                          const medication = item.medication;
                          return (
                            <div
                              key={item.id}
                              className="flex items-center gap-3 p-3 rounded-lg border"
                            >
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <IconPill className="h-4 w-4" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium truncate">
                                  {medication.name || t("caseStudyDetail.unknown")}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {medication.dosage_amount != null && medication.dosage_unit
                                    ? `${medication.dosage_amount} ${medication.dosage_unit}`
                                    : ""}
                                  {medication.frequency
                                    ? ` - ${medication.frequency}`
                                    : ""}
                                </p>
                              </div>
                              <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                                <Link href={`/dashboard/medications/${medication.id}`}>
                                  <IconEye className="h-4 w-4" />
                                  <span className="sr-only">{t("common.view")}</span>
                                </Link>
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Voice Note Section */}
                  {voiceNote && (
                    <div>
                      <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2 mb-2">
                        <IconMicrophone className="h-4 w-4" />
                        {t("caseStudyDetail.sectionVoiceNote")}
                      </h3>
                      <div className="flex items-center gap-3 p-3 rounded-lg border">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <IconMicrophone className="h-4 w-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{voiceNote.title}</p>
                          {voiceNote.durationSeconds != null && (
                            <p className="text-xs text-muted-foreground">
                              {Math.floor(voiceNote.durationSeconds / 60)}:{String(voiceNote.durationSeconds % 60).padStart(2, "0")}
                            </p>
                          )}
                        </div>
                        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                          <Link href="/dashboard/voice-notes">
                            <IconEye className="h-4 w-4" />
                            <span className="sr-only">{t("common.view")}</span>
                          </Link>
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Personal Info Visibility */}
          {profileVisibility && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2">
                  <IconUser className="h-4 w-4" />
                  {t("caseStudyDetail.personalInfoVisibility")}
                </CardTitle>
                <CardDescription>{t("caseStudyDetail.personalInfoVisibilityDesc")}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-1.5">
                  {(
                    [
                      { key: "showProfileImage" as const, label: t("caseStudies.wizard.visibilityProfileImage") },
                      { key: "showName" as const, label: t("caseStudies.wizard.visibilityName") },
                      { key: "showContactInfo" as const, label: t("caseStudies.wizard.visibilityContact") },
                      { key: "showDateOfBirth" as const, label: t("caseStudies.wizard.visibilityDob") },
                      { key: "showGender" as const, label: t("caseStudies.wizard.visibilityGender") },
                      { key: "showBloodType" as const, label: t("caseStudies.wizard.visibilityBloodType") },
                      { key: "showAllergies" as const, label: t("caseStudies.wizard.visibilityAllergies") },
                      { key: "showChronicConditions" as const, label: t("caseStudies.wizard.visibilityChronic") },
                      { key: "showMeasurements" as const, label: t("caseStudies.wizard.visibilityMeasurements") },
                      { key: "showImportantNotes" as const, label: t("caseStudies.wizard.visibilityNotes") },
                    ] as const
                  ).map(({ key, label }) => {
                    const isVisible = profileVisibility[key] !== false;
                    return (
                      <div key={key} className="flex items-center justify-between py-1 text-sm">
                        <span className={isVisible ? "" : "text-muted-foreground line-through"}>{label}</span>
                        {isVisible ? (
                          <IconCheck className="h-4 w-4 text-green-600 dark:text-green-400" />
                        ) : (
                          <IconX className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Share History */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle>{t("caseStudyDetail.shareHistory")}</CardTitle>
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/dashboard/shares/new?caseStudyId=${caseStudy.id}`}>
                    <IconShare className="h-4 w-4 me-1" />
                    {t("caseStudyDetail.newShare")}
                  </Link>
                </Button>
              </div>
              <CardDescription>
                {t("caseStudyDetail.shareHistoryDesc")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {caseStudy.shares.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground">
                  <p className="text-sm">{t("caseStudyDetail.noSharesYet")}</p>
                  <p className="text-xs mt-1">
                    {t("caseStudyDetail.shareWithProviders")}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {caseStudy.shares.map((share) => {
                    const statusInfo = getShareStatusInfo(share, t);
                    const StatusIcon = statusInfo.icon;
                    const isRevokable = share.status === "active";

                    return (
                      <div
                        key={share.id}
                        className="p-3 rounded-lg border space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant={statusInfo.variant} className="text-xs">
                            <StatusIcon className="h-3 w-3 me-1" />
                            {statusInfo.label}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {formatDate(share.created_at, locale)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{t("caseStudyDetail.views")}: {share.view_count}</span>
                          {share.expires_at && (
                            <>
                              <span>•</span>
                              <span>{t("caseStudyDetail.expires")}: {formatDate(share.expires_at, locale)}</span>
                            </>
                          )}
                        </div>
                        {share.short_code && (
                          <div className="flex items-center gap-1 pt-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs"
                              onClick={() => handleCopyLink(share.short_code!)}
                            >
                              <IconCopy className="h-3 w-3 me-1" />
                              {t("caseStudyDetail.copyLink")}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs"
                              asChild
                            >
                              <Link
                                href={`/s/${share.short_code}`}
                                target="_blank"
                              >
                                <IconExternalLink className="h-3 w-3 me-1" />
                                {t("caseStudyDetail.open")}
                              </Link>
                            </Button>
                            {isRevokable && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs text-destructive hover:text-destructive"
                                onClick={() => handleRevokeShare(share.id)}
                                disabled={revokingShareId === share.id}
                              >
                                {revokingShareId === share.id ? (
                                  <IconLoader2 className="h-3 w-3 me-1 animate-spin" />
                                ) : (
                                  <IconLinkOff className="h-3 w-3 me-1" />
                                )}
                                {t("shares.revoke")}
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title={t("caseStudies.deleteTitle")}
        description={t("caseStudies.deleteDescription")}
        confirmLabel={t("common.delete")}
        variant="destructive"
        onConfirm={handleDelete}
        isLoading={isDeleting}
      />
    </div>
  );
}
