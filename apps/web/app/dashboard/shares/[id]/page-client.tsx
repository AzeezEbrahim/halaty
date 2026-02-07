"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  IconArrowLeft,
  IconShare,
  IconFolder,
  IconCopy,
  IconQrcode,
  IconExternalLink,
  IconLinkOff,
  IconTrash,
  IconRefresh,
  IconDownload,
  IconPrinter,
  IconEye,
  IconCalendar,
  IconClock,
  IconLink,
  IconLock,
  IconWorld,
  IconLoader2,
  IconDotsVertical,
  IconChevronLeft,
  IconChevronRight,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { revokeShare, deleteShare, regenerateShareLink } from "@/lib/actions/shares";
import { useLocale } from "@/components/providers/locale-provider";
import type { ShareWithAnalytics, AccessLogEntry } from "@/lib/queries/shares";
import { getExpirationLabel, getShareStatusVariant } from "@/lib/constants/shares";

interface ShareDetailPageClientProps {
  share: ShareWithAnalytics;
  accessLogs: { logs: AccessLogEntry[]; total: number };
  currentPage: number;
}

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDateTime(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getShareStatus(share: ShareWithAnalytics): "active" | "expired" | "revoked" {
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

  // Get base URL for share links (SSR-safe)
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? (typeof window !== "undefined" ? window.location.origin : "");

  // Generate QR code
  const generateQR = React.useCallback(async () => {
    if (!share.short_code || !baseUrl) return;
    const url = `${baseUrl}/s/${share.short_code}`;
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
    return `${baseUrl}/s/${share.short_code}`;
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

    printWindow.document.write(`
      <html>
        <head>
          <title>QR Code - ${share.case_study?.title}</title>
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
          <p>${getShareUrl()}</p>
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
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/dashboard/shares">
              <IconArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
              <span className="sr-only">{t("common.back")}</span>
            </Link>
          </Button>
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <IconShare className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold">
                {share.case_study?.title ?? t("shareDetail.title")}
              </h1>
              <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
                <Badge variant={variant} className="gap-1 capitalize">
                  {getStatusIcon(status)}
                  {t(`shareDetail.status.${status}`)}
                </Badge>
                <span className="flex items-center gap-1">
                  <IconCalendar className="h-3.5 w-3.5" />
                  {t("shareDetail.created")} {formatDate(share.created_at, locale)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleCopyLink}>
            <IconCopy className="h-4 w-4 me-1" />
            {t("shareDetail.copyLink")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setQrModalOpen(true)}>
            <IconQrcode className="h-4 w-4 me-1" />
            {t("shareDetail.qrCode")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-9 w-9">
                <IconDotsVertical className="h-4 w-4" />
                <span className="sr-only">{t("common.actions")}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/s/${share.short_code}`} target="_blank">
                  <IconExternalLink className="me-2 h-4 w-4" />
                  {t("shareDetail.openLink")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/dashboard/case-studies/${share.case_study_id}`}>
                  <IconFolder className="me-2 h-4 w-4" />
                  {t("shareDetail.viewCaseStudy")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setRegenerateConfirmOpen(true)}
                disabled={isRegenerating}
              >
                {isRegenerating ? (
                  <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                ) : (
                  <IconRefresh className="me-2 h-4 w-4" />
                )}
                {t("shareDetail.regenerateLink")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {isActive && (
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => setRevokeConfirmOpen(true)}
                >
                  <IconLinkOff className="me-2 h-4 w-4" />
                  {t("shares.revoke")}
                </DropdownMenuItem>
              )}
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
          {/* Share Link Card */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>{t("shareDetail.shareLink")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 font-mono text-sm">
                <span className="truncate flex-1">{getShareUrl()}</span>
                <Button variant="ghost" size="sm" onClick={handleCopyLink}>
                  <IconCopy className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/s/${share.short_code}`} target="_blank">
                    <IconExternalLink className="me-2 h-4 w-4" />
                    {t("shareDetail.open")}
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setRegenerateConfirmOpen(true)}
                  disabled={isRegenerating}
                >
                  {isRegenerating ? (
                    <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                  ) : (
                    <IconRefresh className="me-2 h-4 w-4" />
                  )}
                  {t("shareDetail.regenerate")}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Analytics */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>{t("shareDetail.analytics")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="p-4 rounded-lg border">
                  <p className="text-sm text-muted-foreground">{t("shareDetail.totalViews")}</p>
                  <p className="text-2xl font-bold">{share.view_count}</p>
                </div>
                <div className="p-4 rounded-lg border">
                  <p className="text-sm text-muted-foreground">{t("shareDetail.uniqueVisitors")}</p>
                  <p className="text-2xl font-bold">{share.unique_visitors}</p>
                </div>
                <div className="p-4 rounded-lg border">
                  <p className="text-sm text-muted-foreground">{t("shareDetail.last7Days")}</p>
                  <p className="text-2xl font-bold">{share.views_last_7_days}</p>
                </div>
                <div className="p-4 rounded-lg border">
                  <p className="text-sm text-muted-foreground">{t("shareDetail.last30Days")}</p>
                  <p className="text-2xl font-bold">{share.views_last_30_days}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Access Log */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle>{t("shareDetail.accessLog")}</CardTitle>
                <span className="text-sm text-muted-foreground">
                  {t("shareDetail.totalEntries").replace("{count}", String(accessLogs.total))}
                </span>
              </div>
              <CardDescription>
                {t("shareDetail.accessLogDesc")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {accessLogs.logs.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <IconEye className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>{t("shareDetail.noAccessLogs")}</p>
                </div>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("shareDetail.dateTime")}</TableHead>
                        <TableHead>{t("shareDetail.ipAddress")}</TableHead>
                        <TableHead className="hidden md:table-cell">{t("shareDetail.userAgent")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {accessLogs.logs.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell>{formatDateTime(log.accessed_at, locale)}</TableCell>
                          <TableCell className="font-mono text-sm">
                            {(log.ip_address as string) ?? "-"}
                          </TableCell>
                          <TableCell className="hidden md:table-cell max-w-[200px] truncate text-muted-foreground text-sm">
                            {log.user_agent ?? "-"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>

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

        {/* Sidebar */}
        <div className="space-y-6">
          {/* QR Code */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>{t("shareDetail.qrCode")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-4">
              {qrDataUrl ? (
                <>
                  <img
                    src={qrDataUrl}
                    alt={t("shareDetail.qrCode")}
                    className="w-48 h-48 rounded-lg border"
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDownloadQR("png")}
                    >
                      <IconDownload className="h-4 w-4 me-1" />
                      PNG
                    </Button>
                    <Button variant="outline" size="sm" onClick={handlePrintQR}>
                      <IconPrinter className="h-4 w-4 me-1" />
                      {t("shareDetail.print")}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="w-48 h-48 rounded-lg border flex items-center justify-center">
                  <IconLoader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Access Settings */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>{t("shareDetail.accessSettings")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{t("shareDetail.accessType")}</span>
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
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{t("shareDetail.expires")}</span>
                <span className="text-sm font-medium">
                  {getExpirationLabel(share.expires_at)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{t("shareDetail.sharedVia")}</span>
                <span className="text-sm font-medium capitalize">
                  {share.shared_via ?? t("shareDetail.link")}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Linked Case Study */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>{t("shareDetail.caseStudy")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Link
                href={`/dashboard/case-studies/${share.case_study_id}`}
                className="flex items-start gap-3 p-3 rounded-lg border hover:bg-accent/50 transition-colors"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <IconFolder className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate">
                    {share.case_study?.title ?? t("caseStudyDetail.unknown")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {share.case_study?.description?.slice(0, 50) ?? "-"}
                  </p>
                </div>
              </Link>
            </CardContent>
          </Card>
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
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={t("shareDetail.qrCode")}
                className="w-64 h-64 rounded-lg border"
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
    </div>
  );
}
