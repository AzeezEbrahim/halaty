"use client";

import * as React from "react";
import Link from "next/link";
import { useActionState } from "react";
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconFolder,
  IconWorld,
  IconLock,
  IconCopy,
  IconQrcode,
  IconExternalLink,
  IconLoader2,
  IconSearch,
  IconLink,
  IconLinkOff,
  IconCalendar,
  IconEye,
} from "@tabler/icons-react";
import { toast } from "sonner";
import confetti from "canvas-confetti";
import { useTheme } from "next-themes";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@workspace/ui/components/radio-group";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { createShare, revokeShare } from "@/lib/actions/shares";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { trackEvent } from "@/lib/analytics";
import { useLocale } from "@/components/providers/locale-provider";
import type { CaseStudyWithShareInfo } from "@/lib/queries/case-studies";
import { SHARE_EXPIRATION_OPTIONS, getExpirationDate } from "@/lib/constants/shares";

interface ShareCreatePageClientProps {
  caseStudies: CaseStudyWithShareInfo[];
  preselectedCaseStudyId?: string;
}

type WizardStep = "select" | "configure" | "ready";

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function ShareCreatePageClient({
  caseStudies,
  preselectedCaseStudyId,
}: ShareCreatePageClientProps) {
  const { t, locale } = useLocale();
  const { resolvedTheme } = useTheme();

  // Wizard state
  const [step, setStep] = React.useState<WizardStep>(
    preselectedCaseStudyId ? "configure" : "select"
  );
  const [selectedCaseStudyId, setSelectedCaseStudyId] = React.useState<string | null>(
    preselectedCaseStudyId ?? null
  );
  const [searchQuery, setSearchQuery] = React.useState("");

  // Share settings
  const [accessType, setAccessType] = React.useState<"public" | "password">("public");
  const [password, setPassword] = React.useState("");
  const [expiration, setExpiration] = React.useState("7d");
  const [customExpiration, _setCustomExpiration] = React.useState("");

  // Result state
  const [shareResult, setShareResult] = React.useState<{
    shareId: string;
    shareToken: string;
    shortCode: string;
  } | null>(null);

  // Revoke state
  const [isRevoked, setIsRevoked] = React.useState(false);
  const [isRevoking, setIsRevoking] = React.useState(false);
  const [revokeConfirmOpen, setRevokeConfirmOpen] = React.useState(false);

  // Create action state
  const createShareWithCaseStudyId = createShare.bind(null, selectedCaseStudyId ?? "");
  const [state, formAction, isPending] = useActionState(createShareWithCaseStudyId, null);

  // Handle form submission result
  React.useEffect(() => {
    if (state?.success && state.data) {
      setShareResult(state.data);
      setStep("ready");
      toast.success(t("shareNew.createSuccess"));
      trackEvent("share_created", { access_type: accessType, expiration, case_study_id: selectedCaseStudyId });

      // Fire confetti side cannons
      const end = Date.now() + 3 * 1000;
      const colors = resolvedTheme === "dark"
        ? ["#ffffff", "#e0e0e0", "#c0c0c0"]
        : ["#1a1a1a", "#333333", "#4d4d4d"];
      const frame = () => {
        if (Date.now() > end) return;
        confetti({ particleCount: 2, angle: 60, spread: 55, startVelocity: 60, origin: { x: 0, y: 0.5 }, colors });
        confetti({ particleCount: 2, angle: 120, spread: 55, startVelocity: 60, origin: { x: 1, y: 0.5 }, colors });
        requestAnimationFrame(frame);
      };
      frame();
    } else if (state && !state.success && state.error?._form) {
      toast.error(state.error._form[0]);
    }
  }, [state, t]);

  // Filter case studies by search
  const filteredCaseStudies = React.useMemo(() => {
    if (!searchQuery.trim()) return caseStudies;
    const query = searchQuery.toLowerCase();
    return caseStudies.filter(
      (cs) =>
        cs.title.toLowerCase().includes(query) ||
        cs.description?.toLowerCase().includes(query)
    );
  }, [caseStudies, searchQuery]);

  // Get selected case study
  const selectedCaseStudy = caseStudies.find((cs) => cs.id === selectedCaseStudyId);

  // Handle next step
  const handleNext = () => {
    if (step === "select" && selectedCaseStudyId) {
      setStep("configure");
    }
  };

  // Handle back step
  const handleBack = () => {
    if (step === "configure") {
      setStep("select");
    }
  };

  // Get share URL
  const getShareUrl = () => {
    if (!shareResult?.shortCode) return "";
    return `${window.location.origin}/share/${shareResult.shortCode}`;
  };

  // Copy link to clipboard
  const handleCopyLink = () => {
    navigator.clipboard.writeText(getShareUrl());
    toast.success(t("shareNew.linkCopied"));
  };

  // Revoke the just-created share
  const confirmRevoke = async () => {
    if (!shareResult) return;

    setIsRevoking(true);
    try {
      const result = await revokeShare(shareResult.shareId);
      if (result.success) {
        toast.success(t("shares.revokeSuccess"));
        setIsRevoked(true);
        trackEvent("share_revoked", { share_id: shareResult.shareId });
      } else {
        toast.error(result.error?._form?.[0] ?? t("shares.revokeFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsRevoking(false);
    }
  };

  // Reset wizard to create another share
  const handleCreateAnother = () => {
    setStep("select");
    setSelectedCaseStudyId(null);
    setShareResult(null);
    setIsRevoked(false);
    setAccessType("public");
    setPassword("");
    setExpiration("7d");
    setSearchQuery("");
  };

  // Calculate expiration date
  const getExpirationDateValue = () => {
    if (expiration === "custom" && customExpiration) {
      return customExpiration;
    }
    if (expiration === "never") {
      return null;
    }
    const date = getExpirationDate(expiration);
    return date ? date.toISOString() : null;
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/dashboard/shares">
            <IconArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
            <span className="sr-only">{t("common.back")}</span>
          </Link>
        </Button>
        <div>
          <h1 className="text-xl font-semibold">{t("shareNew.title")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("shareNew.subtitle")}
          </p>
        </div>
      </div>

      {/* Progress Steps */}
      <div className="flex items-center justify-center gap-2 py-4">
        <button
          type="button"
          onClick={() => step !== "select" && step !== "ready" && setStep("select")}
          disabled={step === "select" || step === "ready"}
          className={cn(
            "flex items-center gap-2 px-3 sm:px-4 py-2 rounded-full text-sm font-medium transition-colors",
            step === "select" ? "bg-primary text-primary-foreground cursor-default" : "bg-muted",
            step === "configure" && "cursor-pointer hover:opacity-80"
          )}
        >
          {step === "select" ? (
            <span className="h-5 w-5 rounded-full bg-primary-foreground text-primary flex items-center justify-center text-xs shrink-0">
              1
            </span>
          ) : (
            <IconCheck className="h-4 w-4 shrink-0" />
          )}
          <span className="hidden sm:inline">{t("shareNew.steps.selectCaseStudy")}</span>
        </button>
        <IconArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180 shrink-0" />
        <button
          type="button"
          onClick={() => step === "select" && selectedCaseStudyId ? setStep("configure") : undefined}
          disabled={step === "configure" || step === "ready" || !selectedCaseStudyId}
          className={cn(
            "flex items-center gap-2 px-3 sm:px-4 py-2 rounded-full text-sm font-medium transition-colors",
            step === "configure"
              ? "bg-primary text-primary-foreground cursor-default"
              : step === "ready"
              ? "bg-muted"
              : "bg-muted text-muted-foreground",
            step === "select" && selectedCaseStudyId && "cursor-pointer hover:opacity-80"
          )}
        >
          {step === "ready" ? (
            <IconCheck className="h-4 w-4 shrink-0" />
          ) : (
            <span
              className={cn(
                "h-5 w-5 rounded-full flex items-center justify-center text-xs shrink-0",
                step === "configure"
                  ? "bg-primary-foreground text-primary"
                  : "bg-muted-foreground/20 text-muted-foreground"
              )}
            >
              2
            </span>
          )}
          <span className="hidden sm:inline">{t("shareNew.steps.configure")}</span>
        </button>
        <IconArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180 shrink-0" />
        <div
          className={cn(
            "flex items-center gap-2 px-3 sm:px-4 py-2 rounded-full text-sm font-medium",
            step === "ready"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground"
          )}
        >
          <span
            className={cn(
              "h-5 w-5 rounded-full flex items-center justify-center text-xs shrink-0",
              step === "ready"
                ? "bg-primary-foreground text-primary"
                : "bg-muted-foreground/20 text-muted-foreground"
            )}
          >
            3
          </span>
          <span className="hidden sm:inline">{t("shareNew.steps.shareReady")}</span>
        </div>
      </div>

      {/* Step 1: Select Case Study */}
      {step === "select" && (
        <div className="max-w-3xl mx-auto w-full space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("shareNew.step1.title")}</CardTitle>
              <CardDescription>
                {t("shareNew.step1.description")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Search */}
              <div className="relative">
                <IconSearch className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder={t("shareNew.step1.searchPlaceholder")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="ps-9"
                />
              </div>

              {/* Case study list */}
              {filteredCaseStudies.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  {caseStudies.length === 0 ? (
                    <>
                      <p>{t("shareNew.step1.noCaseStudies")}</p>
                      <Button asChild className="mt-4">
                        <Link href="/dashboard/case-studies/new">
                          {t("shareNew.step1.createFirst")}
                        </Link>
                      </Button>
                    </>
                  ) : (
                    <p>{t("shareNew.step1.noMatchingSearch")}</p>
                  )}
                </div>
              ) : (
                <RadioGroup
                  value={selectedCaseStudyId ?? ""}
                  onValueChange={setSelectedCaseStudyId}
                  className="space-y-2"
                >
                  {filteredCaseStudies.map((cs) => (
                    <label
                      key={cs.id}
                      className={cn(
                        "flex items-center gap-4 p-4 rounded-lg border cursor-pointer hover:bg-accent/50 transition-colors",
                        selectedCaseStudyId === cs.id && "ring-2 ring-primary bg-accent/50"
                      )}
                    >
                      <RadioGroupItem value={cs.id} />
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <IconFolder className="h-5 w-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{cs.title}</p>
                        {cs.description && (
                          <p className="text-sm text-muted-foreground line-clamp-1">
                            {cs.description}
                          </p>
                        )}
                        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <IconCalendar className="h-3 w-3" />
                            {formatDate(cs.created_at, locale)}
                          </span>
                          {cs.active_shares_count > 0 && (
                            <span className="flex items-center gap-1">
                              <IconLink className="h-3 w-3" />
                              {t("shareNew.step1.activeShares").replace("{count}", String(cs.active_shares_count))}
                            </span>
                          )}
                        </div>
                      </div>
                    </label>
                  ))}
                </RadioGroup>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleNext} disabled={!selectedCaseStudyId}>
              {t("common.next")}
              <IconArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
            </Button>
          </div>
        </div>
      )}

      {/* Step 2: Configure Share */}
      {step === "configure" && selectedCaseStudy && (
        <div className="max-w-3xl mx-auto w-full space-y-6">
          <form action={formAction}>
            <Card>
              <CardHeader>
                <CardTitle>{t("shareNew.step2.title")}</CardTitle>
                <CardDescription>
                  {t("shareNew.step2.description").replace("{title}", selectedCaseStudy.title)}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Access Type */}
                <div className="space-y-3">
                  <Label>{t("shareNew.step2.whoCanAccess")}</Label>
                  <RadioGroup
                    value={accessType}
                    onValueChange={(v: string) => setAccessType(v as "public" | "password")}
                    className="grid grid-cols-2 gap-4"
                  >
                    <label
                      className={cn(
                        "flex flex-col items-center gap-3 p-4 rounded-lg border cursor-pointer hover:bg-accent/50 transition-colors",
                        accessType === "public" && "ring-2 ring-primary bg-accent/50"
                      )}
                    >
                      <RadioGroupItem value="public" className="sr-only" />
                      <IconWorld className="h-8 w-8 text-muted-foreground" />
                      <div className="text-center">
                        <p className="font-medium">{t("shareNew.step2.anyoneWithLink")}</p>
                        <p className="text-xs text-muted-foreground">{t("shareNew.step2.noRestrictions")}</p>
                      </div>
                    </label>
                    <label
                      className={cn(
                        "flex flex-col items-center gap-3 p-4 rounded-lg border cursor-pointer hover:bg-accent/50 transition-colors",
                        accessType === "password" && "ring-2 ring-primary bg-accent/50"
                      )}
                    >
                      <RadioGroupItem value="password" className="sr-only" />
                      <IconLock className="h-8 w-8 text-muted-foreground" />
                      <div className="text-center">
                        <p className="font-medium">{t("shareNew.step2.passwordProtected")}</p>
                        <p className="text-xs text-muted-foreground">{t("shareNew.step2.requiresPassword")}</p>
                      </div>
                    </label>
                  </RadioGroup>
                  <input
                    type="hidden"
                    name="requiresPassword"
                    value={accessType === "password" ? "true" : "false"}
                  />
                </div>

                {/* Password field (conditional) */}
                {accessType === "password" && (
                  <div className="space-y-2">
                    <Label htmlFor="password">{t("shareNew.step2.password")}</Label>
                    <Input
                      id="password"
                      name="password"
                      type="password"
                      placeholder={t("shareNew.step2.passwordPlaceholder")}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required={accessType === "password"}
                      minLength={6}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t("shareNew.step2.passwordMinLength")}
                    </p>
                  </div>
                )}

                {/* Expiration */}
                <div className="space-y-3">
                  <Label>{t("shareNew.step2.linkExpiration")}</Label>
                  <RadioGroup
                    value={expiration}
                    onValueChange={setExpiration}
                    className="grid grid-cols-3 gap-2"
                  >
                    {SHARE_EXPIRATION_OPTIONS.map((option) => (
                      <label
                        key={option.value}
                        className={cn(
                          "flex items-center justify-center p-3 rounded-lg border cursor-pointer hover:bg-accent/50 transition-colors text-sm",
                          expiration === option.value && "ring-2 ring-primary bg-accent/50"
                        )}
                      >
                        <RadioGroupItem value={option.value} className="sr-only" />
                        {t(`shareNew.step2.expiration.${option.value}`)}
                      </label>
                    ))}
                  </RadioGroup>
                  <input
                    type="hidden"
                    name="expiresAt"
                    value={getExpirationDateValue() ?? "never"}
                  />
                </div>

                <input type="hidden" name="sharedVia" value="link" />
              </CardContent>
            </Card>

            <div className="flex justify-between mt-6">
              <Button type="button" variant="outline" onClick={handleBack}>
                <IconArrowLeft className="me-2 h-4 w-4 rtl:-scale-x-100" />
                {t("common.back")}
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                    {t("common.loading")}
                  </>
                ) : (
                  <>
                    {t("shareNew.step2.createShare")}
                    <IconArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                  </>
                )}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Step 3: Share Ready */}
      {step === "ready" && shareResult && (
        <div className="max-w-3xl mx-auto w-full space-y-6">
          <Card>
            <CardHeader className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
                <IconCheck className="h-8 w-8" />
              </div>
              <CardTitle>{t("shareNew.step3.title")}</CardTitle>
              <CardDescription>
                {t("shareNew.step3.description")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Share Link */}
              <div className="space-y-2">
                <Label>{t("shareNew.step3.shareLink")}</Label>
                <div className="flex gap-2">
                  <Input
                    value={getShareUrl()}
                    readOnly
                    className="font-mono text-sm"
                  />
                  <Button onClick={handleCopyLink}>
                    <IconCopy className="me-2 h-4 w-4" />
                    {t("common.copy")}
                  </Button>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" asChild>
                  <Link href={`/share/${shareResult.shortCode}`} target="_blank">
                    <IconExternalLink className="me-2 h-4 w-4" />
                    {t("shareNew.step3.openLink")}
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href={`/dashboard/shares/${shareResult.shareId}`}>
                    <IconQrcode className="me-2 h-4 w-4" />
                    {t("shareNew.step3.viewQrCode")}
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href={`/dashboard/shares/${shareResult.shareId}`}>
                    <IconEye className="me-2 h-4 w-4" />
                    {t("dataTable.actions.viewDetails")}
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-center gap-4">
            <Button variant="outline" asChild>
              <Link href="/dashboard/shares">{t("shareNew.backToShares")}</Link>
            </Button>
            {isRevoked ? (
              <Button onClick={handleCreateAnother}>
                {t("shareNew.step3.createAnother")}
              </Button>
            ) : (
              <Button
                variant="destructive"
                onClick={() => setRevokeConfirmOpen(true)}
                disabled={isRevoking}
              >
                {isRevoking ? (
                  <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                ) : (
                  <IconLinkOff className="me-2 h-4 w-4" />
                )}
                {t("shares.revoke")}
              </Button>
            )}
          </div>

          {/* Revoke Confirmation Dialog */}
          <ConfirmDialog
            open={revokeConfirmOpen}
            onOpenChange={setRevokeConfirmOpen}
            title={t("shares.revokeTitle")}
            description={t("shares.revokeDescription")}
            confirmLabel={t("shares.revoke")}
            variant="destructive"
            onConfirm={confirmRevoke}
            isLoading={isRevoking}
          />
        </div>
      )}
    </div>
  );
}
