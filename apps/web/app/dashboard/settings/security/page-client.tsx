"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Badge } from "@workspace/ui/components/badge";
import { IconLoader2, IconEye, IconEyeOff, IconCheck, IconBrandGoogle, IconBrandWindows, IconBrandApple, IconLink, IconUnlink, IconShieldLock } from "@tabler/icons-react";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@workspace/ui/components/input-otp";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@workspace/ui/components/dialog";
import { changePassword, updatePhoneDirect, removePhone } from "@/lib/actions/auth";
import { enable2FA, disable2FA } from "@/lib/actions/two-factor";
import { createBrowserClient } from "@workspace/supabase/client";
import { PhoneInput, formatPhoneNumber, isValidPhoneNumber, getCountryFlag } from "@/components/phone-input";
import type { Value as PhoneValue } from "react-phone-number-input";
import { useLocale } from "@/components/providers/locale-provider";
import { useSearchParams, useRouter } from "next/navigation";

interface LinkedIdentity {
  id: string;
  provider: string;
  identity_id: string;
  email: string | null;
  created_at: string | null;
}

interface SecurityPageClientProps {
  email: string;
  phone: string | null;
  identities: LinkedIdentity[];
  email2faEnabled: boolean;
}

export function SecurityPageClient({ email, phone: initialPhone, identities, email2faEnabled }: SecurityPageClientProps) {
  const { t } = useLocale();
  const searchParams = useSearchParams();
  const router = useRouter();

  // Show error from OAuth callback (e.g. identity already linked to another account)
  React.useEffect(() => {
    const error = searchParams.get("error");
    if (error) {
      toast.error(error);
      // Clean the URL so the error doesn't persist on refresh
      router.replace("/dashboard/settings/security", { scroll: false });
    }
  }, [searchParams, router]);

  // Form ref for reset
  const passwordFormRef = React.useRef<HTMLFormElement>(null);

  // Password change state
  const [passwordState, passwordAction, passwordPending] = useActionState(
    changePassword,
    null
  );
  const [showCurrentPassword, setShowCurrentPassword] = React.useState(false);
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);

  // Phone state - track locally for immediate UI updates
  const [currentPhone, setCurrentPhone] = React.useState<string | null>(initialPhone);
  const [phoneInputValue, setPhoneInputValue] = React.useState<PhoneValue | undefined>(
    (initialPhone as PhoneValue) ?? undefined
  );
  const [isRemovingPhone, setIsRemovingPhone] = React.useState(false);

  // Phone update state
  const [phoneState, phoneAction, phonePending] = useActionState(
    updatePhoneDirect,
    null
  );

  // Handle password change success
  React.useEffect(() => {
    if (passwordState?.success) {
      toast.success(t("settings.securityAuth.password.changeSuccess"));
      // Reset form
      passwordFormRef.current?.reset();
    } else if (passwordState && !passwordState.success && passwordState.error?._form) {
      toast.error(passwordState.error._form[0]);
    }
  }, [passwordState, t]);

  // Handle phone update success
  React.useEffect(() => {
    if (phoneState?.success) {
      toast.success(t("settings.securityAuth.phone.updateSuccess"));
      // Update local state with the new phone
      if (phoneInputValue) {
        setCurrentPhone(phoneInputValue as string);
      }
    } else if (phoneState && !phoneState.success && phoneState.error?._form) {
      toast.error(phoneState.error._form[0]);
    }
  }, [phoneState, phoneInputValue, t]);

  const handleRemovePhone = async () => {
    setIsRemovingPhone(true);
    try {
      const result = await removePhone();
      if (result.success) {
        toast.success(t("settings.securityAuth.phone.removeSuccess"));
        setCurrentPhone(null);
        setPhoneInputValue(undefined);
      } else {
        toast.error(result.error?._form?.[0] ?? t("settings.securityAuth.phone.removeFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsRemovingPhone(false);
    }
  };

  // 2FA state
  const [is2FAEnabled, setIs2FAEnabled] = React.useState(email2faEnabled);
  const [enable2FAStep, setEnable2FAStep] = React.useState<'idle' | 'verify'>('idle');
  const [otpValue, setOtpValue] = React.useState('');
  const [showDisableDialog, setShowDisableDialog] = React.useState(false);

  const [enableState, enableAction, enablePending] = useActionState(enable2FA, null);
  const [disableState, disableAction, disablePending] = useActionState(disable2FA, null);

  // Handle enable 2FA flow
  React.useEffect(() => {
    if (enableState?.success) {
      const step = enableState.data?.step;
      if (step === 'verify') {
        setEnable2FAStep('verify');
        toast.success(t('settings.securityAuth.twoFactor.codeSent'));
      } else if (step === 'done') {
        setIs2FAEnabled(true);
        setEnable2FAStep('idle');
        setOtpValue('');
        toast.success(t('settings.securityAuth.twoFactor.enabledSuccess'));
      }
    } else if (enableState && !enableState.success && enableState.error?._form) {
      toast.error(enableState.error._form[0]);
    }
  }, [enableState, t]);

  // Handle disable 2FA
  React.useEffect(() => {
    if (disableState?.success) {
      setIs2FAEnabled(false);
      setShowDisableDialog(false);
      toast.success(t('settings.securityAuth.twoFactor.disabledSuccess'));
    } else if (disableState && !disableState.success && disableState.error?._form) {
      toast.error(disableState.error._form[0]);
    }
  }, [disableState, t]);

  const handleStartEnable2FA = () => {
    React.startTransition(() => {
      const formData = new FormData();
      formData.append('step', 'send');
      enableAction(formData);
    });
  };

  const handleVerifyEnable2FA = () => {
    React.startTransition(() => {
      const formData = new FormData();
      formData.append('step', 'verify');
      formData.append('code', otpValue);
      enableAction(formData);
    });
  };

  const handleCancelEnable2FA = () => {
    setEnable2FAStep('idle');
    setOtpValue('');
  };

  // OAuth linking state
  const [linkingProvider, setLinkingProvider] = React.useState<string | null>(null);
  const [unlinkingProvider, setUnlinkingProvider] = React.useState<string | null>(null);

  const getLinkedIdentity = (provider: string) =>
    identities.find((i) => i.provider === provider);

  const handleLinkProvider = async (provider: 'google' | 'apple' | 'azure') => {
    setLinkingProvider(provider);
    try {
      const supabase = createBrowserClient();
      const { error } = await supabase.auth.linkIdentity({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/dashboard/settings/security`,
        },
      });
      if (error) {
        toast.error(error.message);
        setLinkingProvider(null);
      }
    } catch {
      toast.error(t("errors.generic"));
      setLinkingProvider(null);
    }
  };

  const handleUnlinkProvider = async (provider: string) => {
    const identity = getLinkedIdentity(provider);
    if (!identity) return;

    // Prevent unlinking if it's the only identity
    if (identities.length <= 1) {
      toast.error(t("settings.securityAuth.social.cantUnlinkLast"));
      return;
    }

    setUnlinkingProvider(provider);
    try {
      const supabase = createBrowserClient();
      const { error } = await supabase.auth.unlinkIdentity({
        id: identity.id,
        identity_id: identity.identity_id,
      } as Parameters<typeof supabase.auth.unlinkIdentity>[0]);
      if (error) {
        toast.error(error.message);
      } else {
        toast.success(t("settings.securityAuth.social.unlinkSuccess"));
        // Reload to refresh identities
        window.location.reload();
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setUnlinkingProvider(null);
    }
  };

  // Format phone for display - check if it's a valid phone using library validation
  const hasValidPhone = currentPhone ? isValidPhoneNumber(currentPhone) : false;
  const displayPhone = hasValidPhone ? formatPhoneNumber(currentPhone!) : null;
  const PhoneFlag = hasValidPhone ? getCountryFlag(currentPhone!) : null;

  // Check if phone input has changed from current
  const phoneHasChanged = phoneInputValue !== currentPhone && phoneInputValue !== undefined;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">
          {t("settings.securityAuth.title")}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {t("settings.securityAuth.subtitle")}
        </p>
      </div>

      {/* Email */}
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.securityAuth.email.title")}</CardTitle>
          <CardDescription>
            {t("settings.securityAuth.email.description")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">{t("settings.securityAuth.email.label")}</Label>
            <Input id="email" type="email" value={email} disabled />
            <p className="text-xs text-muted-foreground">
              {t("settings.securityAuth.email.notSupported")}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Password */}
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.securityAuth.password.title")}</CardTitle>
          <CardDescription>
            {t("settings.securityAuth.password.description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form ref={passwordFormRef} action={passwordAction} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="currentPassword">{t("settings.securityAuth.password.currentPassword")}</Label>
              <div className="relative">
                <Input
                  id="currentPassword"
                  name="currentPassword"
                  type={showCurrentPassword ? "text" : "password"}
                  placeholder={t("settings.securityAuth.password.currentPlaceholder")}
                  autoComplete="current-password"
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute end-0 top-0 h-full px-3"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                >
                  {showCurrentPassword ? (
                    <IconEyeOff className="h-4 w-4" />
                  ) : (
                    <IconEye className="h-4 w-4" />
                  )}
                </Button>
              </div>
              {passwordState && !passwordState.success && passwordState.error?.currentPassword && (
                <p className="text-sm text-destructive">
                  {passwordState.error.currentPassword[0]}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="newPassword">{t("settings.securityAuth.password.newPassword")}</Label>
              <div className="relative">
                <Input
                  id="newPassword"
                  name="newPassword"
                  type={showNewPassword ? "text" : "password"}
                  placeholder={t("settings.securityAuth.password.newPlaceholder")}
                  autoComplete="new-password"
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute end-0 top-0 h-full px-3"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                >
                  {showNewPassword ? (
                    <IconEyeOff className="h-4 w-4" />
                  ) : (
                    <IconEye className="h-4 w-4" />
                  )}
                </Button>
              </div>
              {passwordState && !passwordState.success && passwordState.error?.newPassword && (
                <p className="text-sm text-destructive">
                  {passwordState.error.newPassword[0]}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">{t("settings.securityAuth.password.confirmPassword")}</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder={t("settings.securityAuth.password.confirmPlaceholder")}
                  autoComplete="new-password"
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute end-0 top-0 h-full px-3"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                >
                  {showConfirmPassword ? (
                    <IconEyeOff className="h-4 w-4" />
                  ) : (
                    <IconEye className="h-4 w-4" />
                  )}
                </Button>
              </div>
              {passwordState && !passwordState.success && passwordState.error?.confirmPassword && (
                <p className="text-sm text-destructive">
                  {passwordState.error.confirmPassword[0]}
                </p>
              )}
            </div>

            <Button type="submit" disabled={passwordPending}>
              {passwordPending && (
                <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
              )}
              {t("settings.securityAuth.password.changeButton")}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Phone Number */}
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.securityAuth.phone.title")}</CardTitle>
          <CardDescription>
            {hasValidPhone
              ? t("settings.securityAuth.phone.descriptionUpdate")
              : t("settings.securityAuth.phone.descriptionAdd")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Show current phone if exists */}
          {hasValidPhone && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
              <div className="flex items-center gap-3">
                {PhoneFlag}
                <div>
                  <p className="text-sm font-medium">{displayPhone}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("settings.securityAuth.phone.currentPhone")}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <IconCheck className="h-4 w-4 text-green-500" />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleRemovePhone}
                  disabled={isRemovingPhone}
                  className="text-destructive hover:text-destructive"
                >
                  {isRemovingPhone && (
                    <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                  )}
                  {t("settings.securityAuth.phone.removeButton")}
                </Button>
              </div>
            </div>
          )}

          {/* Phone input form */}
          <form action={phoneAction} className="space-y-4">
            <div className="space-y-2">
              <Label>{hasValidPhone ? t("settings.securityAuth.phone.newPhoneLabel") : t("settings.securityAuth.phone.phoneLabel")}</Label>
              <PhoneInput
                value={phoneInputValue}
                onChange={setPhoneInputValue}
                defaultCountry="SA"
                name="phone"
                placeholder={t("settings.securityAuth.phone.placeholder")}
              />
              {phoneState && !phoneState.success && phoneState.error?.phone && (
                <p className="text-sm text-destructive">
                  {phoneState.error.phone[0]}
                </p>
              )}
            </div>

            <Button
              type="submit"
              disabled={phonePending || (!phoneHasChanged && hasValidPhone)}
            >
              {phonePending && (
                <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
              )}
              {hasValidPhone ? t("settings.securityAuth.phone.updateButton") : t("settings.securityAuth.phone.addButton")}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Social Authentication */}
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.securityAuth.social.title")}</CardTitle>
          <CardDescription>
            {t("settings.securityAuth.social.description")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {([
            { provider: 'google' as const, label: t("settings.securityAuth.social.google"), icon: IconBrandGoogle },
          ]).map(({ provider, label, icon: Icon }) => {
            const linked = getLinkedIdentity(provider);
            const isLinking = linkingProvider === provider;
            const isUnlinking = unlinkingProvider === provider;
            return (
              <div key={provider} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">{label}</p>
                    {linked ? (
                      <p className="text-xs text-muted-foreground">
                        {linked.email ?? t("settings.securityAuth.social.connected")}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {t("settings.securityAuth.social.notConnected")}
                      </p>
                    )}
                  </div>
                </div>
                {linked ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleUnlinkProvider(provider)}
                    disabled={isUnlinking || identities.length <= 1}
                  >
                    {isUnlinking ? (
                      <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                    ) : (
                      <IconUnlink className="me-2 h-4 w-4" />
                    )}
                    {t("settings.securityAuth.social.disconnect")}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleLinkProvider(provider)}
                    disabled={isLinking}
                  >
                    {isLinking ? (
                      <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                    ) : (
                      <IconLink className="me-2 h-4 w-4" />
                    )}
                    {t("settings.securityAuth.social.connect")}
                  </Button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Two-Factor Authentication */}
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.securityAuth.twoFactor.title")}</CardTitle>
          <CardDescription>
            {t("settings.securityAuth.twoFactor.description")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                <IconShieldLock className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-medium">{t("settings.securityAuth.twoFactor.email2fa")}</p>
                <p className="text-xs text-muted-foreground">
                  {t("settings.securityAuth.twoFactor.email2faDesc")}
                </p>
              </div>
            </div>
            <Badge variant={is2FAEnabled ? "default" : "secondary"}>
              {is2FAEnabled
                ? t("settings.securityAuth.twoFactor.enabled")
                : t("settings.securityAuth.twoFactor.disabled")}
            </Badge>
          </div>

          {/* Enable 2FA: send code step */}
          {!is2FAEnabled && enable2FAStep === 'idle' && (
            <Button
              variant="outline"
              onClick={handleStartEnable2FA}
              disabled={enablePending}
            >
              {enablePending && <IconLoader2 className="me-2 h-4 w-4 animate-spin" />}
              {t("settings.securityAuth.twoFactor.enableButton")}
            </Button>
          )}

          {/* Enable 2FA: verify code step */}
          {!is2FAEnabled && enable2FAStep === 'verify' && (
            <div className="space-y-4 rounded-lg border p-4">
              <p className="text-sm text-muted-foreground">
                {t("settings.securityAuth.twoFactor.enterCode")}
              </p>

              {enableState && !enableState.success && enableState.error?._form && (
                <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive text-center">
                  {enableState.error._form[0]}
                </div>
              )}

              <div className="flex justify-center">
                <InputOTP
                  maxLength={6}
                  value={otpValue}
                  onChange={setOtpValue}
                  autoFocus
                >
                  <InputOTPGroup className="gap-2">
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                  </InputOTPGroup>
                </InputOTP>
              </div>

              <div className="flex gap-2">
                <Button
                  onClick={handleVerifyEnable2FA}
                  disabled={enablePending || otpValue.length !== 6}
                >
                  {enablePending && <IconLoader2 className="me-2 h-4 w-4 animate-spin" />}
                  {t("settings.securityAuth.twoFactor.verifyButton")}
                </Button>
                <Button variant="ghost" onClick={handleCancelEnable2FA}>
                  {t("settings.securityAuth.twoFactor.cancel")}
                </Button>
              </div>
            </div>
          )}

          {/* Disable 2FA */}
          {is2FAEnabled && (
            <Button
              variant="outline"
              onClick={() => setShowDisableDialog(true)}
            >
              {t("settings.securityAuth.twoFactor.disableButton")}
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Disable 2FA Dialog */}
      <Dialog open={showDisableDialog} onOpenChange={setShowDisableDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("settings.securityAuth.twoFactor.disableTitle")}</DialogTitle>
            <DialogDescription>
              {t("settings.securityAuth.twoFactor.disableDesc")}
            </DialogDescription>
          </DialogHeader>
          <form action={disableAction} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="disable2fa-password">{t("settings.securityAuth.password.currentPassword")}</Label>
              <Input
                id="disable2fa-password"
                name="password"
                type="password"
                placeholder={t("settings.securityAuth.password.currentPlaceholder")}
                autoComplete="current-password"
                required
              />
              {disableState && !disableState.success && disableState.error?.password && (
                <p className="text-sm text-destructive">
                  {disableState.error.password[0]}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setShowDisableDialog(false)}>
                {t("settings.securityAuth.twoFactor.cancel")}
              </Button>
              <Button type="submit" variant="destructive" disabled={disablePending}>
                {disablePending && <IconLoader2 className="me-2 h-4 w-4 animate-spin" />}
                {t("settings.securityAuth.twoFactor.disableConfirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Account */}
      <Card className="border-destructive">
        <CardHeader>
          <CardTitle>{t("settings.securityAuth.deleteAccount.title")}</CardTitle>
          <CardDescription>
            {t("settings.securityAuth.deleteAccount.description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" disabled>
            {t("settings.securityAuth.deleteAccount.button")}
          </Button>
          <p className="text-xs text-muted-foreground mt-2">
            {t("settings.securityAuth.deleteAccount.notAvailable")}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
