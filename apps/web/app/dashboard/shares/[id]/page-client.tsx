"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { QRCode as QRCodeSvg } from "@workspace/ui/components/qr-code";
import { ConsultationRoomCard } from "@/components/consultation/consultation-room-card";
import {
  IconArrowLeft,
  IconShare,
  IconFolder,
  IconCopy,
  IconExternalLink,
  IconLinkOff,
  IconTrash,
  IconRefresh,
  IconDownload,
  IconPrinter,
  IconEye,
  IconClock,
  IconLink,
  IconLock,
  IconWorld,
  IconLoader2,
  IconChevronLeft,
  IconChevronRight,
  IconKey,
  IconEyeOff,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { Separator } from "@workspace/ui/components/separator";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  revokeShare,
  deleteShare,
  regenerateShareLink,
  updateShare,
} from "@/lib/actions/shares";
import { useLocale } from "@/components/providers/locale-provider";
import type { ShareWithCaseStudy, AccessLogEntry, AccessMapPoint } from "@/lib/queries/shares";
import { AccessMap } from "@/components/shares/access-map";
import { getExpirationLabel, getShareStatusVariant } from "@/lib/constants/shares";

interface ShareDetailPageClientProps {
  share: ShareWithCaseStudy;
  accessLogs: { logs: AccessLogEntry[]; total: number };
  currentPage: number;
  mapPoints: AccessMapPoint[];
}

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDateTime(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getShareStatus(share: ShareWithCaseStudy): "active" | "expired" | "revoked" {
  if (share.status === "revoked") return "revoked";
  if (share.expires_at && new Date(share.expires_at) < new Date()) return "expired";
  return "active";
}

function getStatusIcon(status: "active" | "expired" | "revoked") {
  switch (status) {
    case "active":
      return <IconLink className="h-4 w-4" />;
    case "expired":
      return <IconClock className="h-4 w-4" />;
    case "revoked":
      return <IconLinkOff className="h-4 w-4" />;
  }
}

export function ShareDetailPageClient({
  share,
  accessLogs,
  currentPage,
  mapPoints,
}: ShareDetailPageClientProps) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const status = getShareStatus(share);
  const variant = getShareStatusVariant(status);
  const isActive = status === "active";

  // State
  const [isRevoking, setIsRevoking] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [isRegenerating, setIsRegenerating] = React.useState(false);
  const [revokeConfirmOpen, setRevokeConfirmOpen] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const [regenerateConfirmOpen, setRegenerateConfirmOpen] = React.useState(false);
  const [qrModalOpen, setQrModalOpen] = React.useState(false);
  const [qrDataUrl, setQrDataUrl] = React.useState<string | null>(null);
  const [changePasswordOpen, setChangePasswordOpen] = React.useState(false);
  const [newPassword, setNewPassword] = React.useState("");
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [isSavingPassword, setIsSavingPassword] = React.useState(false);

  // Get base URL for share links (SSR-safe)
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? (typeof window !== "undefined" ? window.location.origin : "");

  // Generate QR code
  const generateQR = React.useCallback(async () => {
    if (!share.short_code || !baseUrl) return;
    const url = `${baseUrl}/share/${share.short_code}`;
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width: 300,
        margin: 2,
        color: {
          dark: "#000000",
          light: "#FFFFFF",
        },
      });
      setQrDataUrl(dataUrl);
    } catch (err) {
      console.error("Failed to generate QR code:", err);
    }
  }, [share.short_code, baseUrl]);

  // Generate QR on mount
  React.useEffect(() => {
    generateQR();
  }, [generateQR]);

  // Get share URL (SSR-safe)
  const getShareUrl = () => {
    if (!share.short_code) return "";
    return `${baseUrl}/share/${share.short_code}`;
  };

  // Copy link to clipboard
  const handleCopyLink = () => {
    navigator.clipboard.writeText(getShareUrl());
    toast.success(t("shares.linkCopied"));
  };

  // Handle revoke
  const handleRevoke = async () => {
    setIsRevoking(true);
    try {
      const result = await revokeShare(share.id);
      if (result.success) {
        toast.success(t("shares.revokeSuccess"));
        router.refresh();
      } else {
        toast.error(result.error?._form?.[0] ?? t("shares.revokeFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsRevoking(false);
      setRevokeConfirmOpen(false);
    }
  };

  // Handle delete
  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteShare(share.id);
      if (result.success) {
        toast.success(t("shares.deleteSuccess"));
        router.push("/dashboard/shares");
      } else {
        toast.error(result.error?._form?.[0] ?? t("shares.deleteFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsDeleting(false);
      setDeleteConfirmOpen(false);
    }
  };

  // Handle change password — passwords are bcrypt-hashed in the DB so we
  // can't reveal the existing one; the only safe operation is replace.
  const handleChangePassword = async () => {
    if (newPassword.length < 6) {
      toast.error(t("shareDetail.changePasswordFailed"));
      return;
    }
    setIsSavingPassword(true);
    try {
      const formData = new FormData();
      formData.set("requiresPassword", "true");
      formData.set("password", newPassword);
      const result = await updateShare(share.id, null, formData);
      if (result.success) {
        toast.success(t("shareDetail.changePasswordSuccess"));
        setChangePasswordOpen(false);
        setNewPassword("");
        setShowNewPassword(false);
        router.refresh();
      } else {
        toast.error(
          result.error?.password?.[0] ??
            result.error?._form?.[0] ??
            t("shareDetail.changePasswordFailed"),
        );
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsSavingPassword(false);
    }
  };

  // Handle regenerate
  const handleRegenerate = async () => {
    setIsRegenerating(true);
    try {
      const result = await regenerateShareLink(share.id);
      if (result.success) {
        toast.success(t("shareDetail.regenerateSuccess"));
        router.refresh();
      } else {
        toast.error(result.error?._form?.[0] ?? t("shareDetail.regenerateFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsRegenerating(false);
      setRegenerateConfirmOpen(false);
    }
  };

  // Download QR code
  const handleDownloadQR = (format: "png" | "svg") => {
    if (!qrDataUrl) return;

    const link = document.createElement("a");
    link.download = `share-${share.short_code}.${format}`;
    link.href = qrDataUrl;
    link.click();
  };

  // Print QR code
  const handlePrintQR = () => {
    if (!qrDataUrl) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    // Sanitize user content to prevent XSS via document.write
    const escapeHtml = (str: string) =>
      str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");

    const safeTitle = escapeHtml(share.case_study?.title || "");
    const safeUrl = escapeHtml(getShareUrl());

    printWindow.document.write(`
      <html>
        <head>
          <title>QR Code - ${safeTitle}</title>
          <style>
            body {
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              min-height: 100vh;
              margin: 0;
              font-family: system-ui, sans-serif;
            }
            img { max-width: 300px; margin-bottom: 20px; }
            p { font-size: 14px; color: #666; }
          </style>
        </head>
        <body>
          <img src="${qrDataUrl}" alt="QR Code" />
          <p>${safeUrl}</p>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
  };

  // Pagination
  const totalPages = Math.ceil(accessLogs.total / 20);
  const hasPrevPage = currentPage > 1;
  const hasNextPage = currentPage < totalPages;

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/dashboard/shares">
              <IconArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
              <span className="sr-only">{t("common.back")}</span>
            </Link>
          </Button>
          <h1 className="text-xl font-semibold">
            {share.case_study?.title ?? t("shareDetail.title")}
          </h1>
        </div>

        {/* Direct action buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" asChild>
            <Link href={`/share/${share.short_code}`} target="_blank">
              <IconExternalLink className="h-4 w-4 sm:me-1" />
              <span className="hidden sm:inline">{t("shareDetail.openLink")}</span>
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/dashboard/case-studies/${share.case_study_id}`}>
              <IconFolder className="h-4 w-4 sm:me-1" />
              <span className="hidden sm:inline">{t("shareDetail.viewCaseStudy")}</span>
            </Link>
          </Button>
          {isActive && (
            <Button
              variant="outline"
              size="sm"
              className="text-destructive border-destructive/30 hover:bg-destructive/10"
              onClick={() => setRevokeConfirmOpen(true)}
            >
              <IconLinkOff className="h-4 w-4 sm:me-1" />
              <span className="hidden sm:inline">{t("shares.revoke")}</span>
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive hover:bg-destructive/10"
            onClick={() => setDeleteConfirmOpen(true)}
          >
            <IconTrash className="h-4 w-4 sm:me-1" />
            <span className="hidden sm:inline">{t("common.delete")}</span>
          </Button>
        </div>
      </div>

      {/* Content: Two-column grid */}
      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        {/* Left column: Access Map + Recent Access (on mobile, pushed below share link) */}
        <div className="order-2 lg:order-1 space-y-6">
          {/* Access Map */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle>{t("shareDetail.accessMap")}</CardTitle>
                <span className="text-sm text-muted-foreground">
                  {t("shareDetail.totalEntries").replace("{count}", String(accessLogs.total))}
                </span>
              </div>
              <CardDescription>
                {t("shareDetail.accessMapDesc")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AccessMap points={mapPoints} />
            </CardContent>
          </Card>

          {/* Recent Access Table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>{t("shareDetail.recentAccess")}</CardTitle>
            </CardHeader>
            <CardContent>
              {accessLogs.logs.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <IconEye className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>{t("shareDetail.noAccessLogs")}</p>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="whitespace-nowrap">{t("shareDetail.dateTime")}</TableHead>
                        <TableHead className="whitespace-nowrap">{t("shareDetail.location")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {accessLogs.logs.map((log) => {
                        const city = (log as AccessLogEntry & { city?: string; country_code?: string }).city;
                        const countryCode = (log as AccessLogEntry & { city?: string; country_code?: string }).country_code;
                        const locationText = city
                          ? `${city}, ${countryCode}`
                          : countryCode || t("shareDetail.unknownLocation");

                        return (
                          <TableRow key={log.id}>
                            <TableCell>{formatDateTime(log.accessed_at, locale)}</TableCell>
                            <TableCell className="text-sm">
                              {locationText}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                  </div>

                  {/* Pagination */}
                  {totalPages > 1 && (
                    <div className="flex items-center justify-center gap-2 mt-4">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!hasPrevPage}
                        asChild={hasPrevPage}
                      >
                        {hasPrevPage ? (
                          <Link href={`?page=${currentPage - 1}`}>
                            <IconChevronLeft className="h-4 w-4 me-1 rtl:rotate-180" />
                            {t("shareDetail.previous")}
                          </Link>
                        ) : (
                          <>
                            <IconChevronLeft className="h-4 w-4 me-1 rtl:rotate-180" />
                            {t("shareDetail.previous")}
                          </>
                        )}
                      </Button>
                      <span className="text-sm text-muted-foreground">
                        {t("shareDetail.pageOf").replace("{current}", String(currentPage)).replace("{total}", String(totalPages))}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!hasNextPage}
                        asChild={hasNextPage}
                      >
                        {hasNextPage ? (
                          <Link href={`?page=${currentPage + 1}`}>
                            {t("shareDetail.next")}
                            <IconChevronRight className="h-4 w-4 ms-1 rtl:rotate-180" />
                          </Link>
                        ) : (
                          <>
                            {t("shareDetail.next")}
                            <IconChevronRight className="h-4 w-4 ms-1 rtl:rotate-180" />
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right column: Share Link & Details (on mobile, shown first) */}
        <div className="order-1 lg:order-2 lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>{t("shareDetail.shareLink")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* QR Code — SVG, theme-reactive (uses var(--foreground)/var(--background)) */}
              <div className="flex flex-col items-center gap-2">
                {share.short_code && baseUrl ? (
                  <button
                    type="button"
                    onClick={() => setQrModalOpen(true)}
                    aria-label={t("shareDetail.qrCode")}
                    className="rounded-lg border hover:ring-2 hover:ring-primary/20 transition-all cursor-pointer"
                  >
                    <QRCodeSvg value={getShareUrl()} size={128} className="rounded-lg" />
                  </button>
                ) : (
                  <div className="w-32 h-32 rounded-lg border flex items-center justify-center">
                    <IconLoader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                )}
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-2"
                    onClick={() => handleDownloadQR("png")}
                  >
                    <IconDownload className="h-3 w-3 me-1" />
                    PNG
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-2"
                    onClick={handlePrintQR}
                  >
                    <IconPrinter className="h-3 w-3 me-1" />
                    {t("shareDetail.print")}
                  </Button>
                </div>
              </div>

              <Separator />

              {/* URL bar */}
              <div className="flex items-center gap-1.5 p-2.5 rounded-lg bg-muted/50 font-mono text-xs">
                <span className="truncate flex-1 min-w-0">{getShareUrl()}</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={handleCopyLink}>
                      <IconCopy className="h-4 w-4" />
                      <span className="sr-only">{t("shareDetail.copyLink")}</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{t("shareDetail.copyLink")}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      onClick={() => setRegenerateConfirmOpen(true)}
                      disabled={isRegenerating}
                    >
                      {isRegenerating ? (
                        <IconLoader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <IconRefresh className="h-4 w-4" />
                      )}
                      <span className="sr-only">{t("shareDetail.regenerate")}</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{t("shareDetail.regenerate")}</TooltipContent>
                </Tooltip>
              </div>

              {/* Metadata */}
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t("shares.filter.status")}:</span>
                  <Badge variant={variant} className="gap-1 capitalize">
                    {getStatusIcon(status)}
                    {t(`shareDetail.status.${status}`)}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t("shareDetail.created")}:</span>
                  <span className="font-medium">{formatDate(share.created_at, locale)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t("shareDetail.accessType")}:</span>
                  <div className="flex items-center gap-1">
                    {share.requires_password ? (
                      <Badge variant="secondary" className="gap-1">
                        <IconLock className="h-3 w-3" />
                        {t("shares.accessType.password")}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="gap-1">
                        <IconWorld className="h-3 w-3" />
                        {t("shares.accessType.public")}
                      </Badge>
                    )}
                    {share.requires_password && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={() => setChangePasswordOpen(true)}
                            aria-label={t("shareDetail.changePassword")}
                          >
                            <IconKey className="h-3.5 w-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          {t("shareDetail.changePassword")}
                        </TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                </div>
                {status !== "revoked" && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{t("shareDetail.expires")}:</span>
                    <span className="font-medium">{getExpirationLabel(share.expires_at, t)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t("shareDetail.caseStudy")}:</span>
                  <Link
                    href={`/dashboard/case-studies/${share.case_study_id}`}
                    className="font-medium hover:underline truncate ms-2"
                  >
                    {share.case_study?.title ?? t("caseStudyDetail.unknown")}
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Live Case Room — patient host controls */}
          {share.short_code && (
            <div className="mt-4">
              <ConsultationRoomCard
                role="patient"
                shareToken={share.short_code}
                caseTitle={share.case_study?.title}
              />
            </div>
          )}
        </div>
      </div>

      {/* QR Modal */}
      <Dialog open={qrModalOpen} onOpenChange={setQrModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("shareDetail.qrCode")}</DialogTitle>
            <DialogDescription>
              {t("shareDetail.qrModalDesc")}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-4">
            {share.short_code && baseUrl && (
              <QRCodeSvg
                value={getShareUrl()}
                size={256}
                className="rounded-lg border"
              />
            )}
            <p className="text-sm text-muted-foreground font-mono">
              {getShareUrl()}
            </p>
          </div>
          <div className="flex justify-center gap-2">
            <Button variant="outline" onClick={() => handleDownloadQR("png")}>
              <IconDownload className="h-4 w-4 me-2" />
              {t("shareDetail.downloadPng")}
            </Button>
            <Button variant="outline" onClick={handlePrintQR}>
              <IconPrinter className="h-4 w-4 me-2" />
              {t("shareDetail.print")}
            </Button>
            <Button onClick={handleCopyLink}>
              <IconCopy className="h-4 w-4 me-2" />
              {t("shareDetail.copyLink")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Revoke Confirmation Dialog */}
      <ConfirmDialog
        open={revokeConfirmOpen}
        onOpenChange={setRevokeConfirmOpen}
        title={t("shares.revokeTitle")}
        description={t("shares.revokeDescription")}
        confirmLabel={t("shares.revoke")}
        variant="destructive"
        onConfirm={handleRevoke}
        isLoading={isRevoking}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title={t("shares.deleteTitle")}
        description={t("shares.deleteDescription")}
        confirmLabel={t("common.delete")}
        variant="destructive"
        onConfirm={handleDelete}
        isLoading={isDeleting}
      />

      {/* Regenerate Confirmation Dialog */}
      <ConfirmDialog
        open={regenerateConfirmOpen}
        onOpenChange={setRegenerateConfirmOpen}
        title={t("shareDetail.regenerateTitle")}
        description={t("shareDetail.regenerateDesc")}
        confirmLabel={t("shareDetail.regenerate")}
        onConfirm={handleRegenerate}
        isLoading={isRegenerating}
      />

      {/* Change Password Dialog */}
      <Dialog
        open={changePasswordOpen}
        onOpenChange={(open) => {
          setChangePasswordOpen(open);
          if (!open) {
            setNewPassword("");
            setShowNewPassword(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("shareDetail.changePasswordTitle")}</DialogTitle>
            <DialogDescription>
              {t("shareDetail.changePasswordDesc")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="new-share-password">
              {t("shareDetail.newPasswordLabel")}
            </Label>
            <div className="relative">
              <Input
                id="new-share-password"
                type={showNewPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={t("shareDetail.newPasswordPlaceholder")}
                autoComplete="new-password"
                className="pe-10"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !isSavingPassword) {
                    e.preventDefault();
                    void handleChangePassword();
                  }
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute end-1 top-1/2 -translate-y-1/2 h-7 w-7"
                onClick={() => setShowNewPassword((v) => !v)}
                aria-label={
                  showNewPassword
                    ? t("auth.signup.hidePassword")
                    : t("auth.signup.showPassword")
                }
              >
                {showNewPassword ? (
                  <IconEyeOff className="h-4 w-4" />
                ) : (
                  <IconEye className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setChangePasswordOpen(false)}
              disabled={isSavingPassword}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleChangePassword}
              disabled={isSavingPassword || newPassword.length < 6}
            >
              {isSavingPassword && (
                <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
              )}
              {t("shareDetail.changePasswordSubmit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
