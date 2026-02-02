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
import { IconLoader2, IconEye, IconEyeOff, IconCheck } from "@tabler/icons-react";
import { changePassword, updatePhoneDirect, removePhone } from "@/lib/actions/auth";
import { PhoneInput, formatPhoneNumber, isValidPhoneNumber, getCountryFlag } from "@/components/phone-input";
import type { Value as PhoneValue } from "react-phone-number-input";

interface SecurityPageClientProps {
  email: string;
  phone: string | null;
}

export function SecurityPageClient({ email, phone: initialPhone }: SecurityPageClientProps) {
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
      toast.success("Password changed successfully");
      // Reset form
      passwordFormRef.current?.reset();
    } else if (passwordState && !passwordState.success && passwordState.error?._form) {
      toast.error(passwordState.error._form[0]);
    }
  }, [passwordState]);

  // Handle phone update success
  React.useEffect(() => {
    if (phoneState?.success) {
      toast.success("Phone number updated successfully");
      // Update local state with the new phone
      if (phoneInputValue) {
        setCurrentPhone(phoneInputValue as string);
      }
    } else if (phoneState && !phoneState.success && phoneState.error?._form) {
      toast.error(phoneState.error._form[0]);
    }
  }, [phoneState, phoneInputValue]);

  const handleRemovePhone = async () => {
    setIsRemovingPhone(true);
    try {
      const result = await removePhone();
      if (result.success) {
        toast.success("Phone number removed");
        setCurrentPhone(null);
        setPhoneInputValue(undefined);
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to remove phone");
      }
    } catch {
      toast.error("An error occurred");
    } finally {
      setIsRemovingPhone(false);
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
          Security & Authentication
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your account security settings
        </p>
      </div>

      {/* Email */}
      <Card>
        <CardHeader>
          <CardTitle>Email Address</CardTitle>
          <CardDescription>
            Your primary email for login and notifications
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} disabled />
            <p className="text-xs text-muted-foreground">
              Email changes are not currently supported
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Password */}
      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>
            Enter your current password and choose a new one
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form ref={passwordFormRef} action={passwordAction} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="currentPassword">Current Password</Label>
              <div className="relative">
                <Input
                  id="currentPassword"
                  name="currentPassword"
                  type={showCurrentPassword ? "text" : "password"}
                  placeholder="Enter current password"
                  autoComplete="current-password"
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3"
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
              <Label htmlFor="newPassword">New Password</Label>
              <div className="relative">
                <Input
                  id="newPassword"
                  name="newPassword"
                  type={showNewPassword ? "text" : "password"}
                  placeholder="Enter new password (min 8 characters)"
                  autoComplete="new-password"
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3"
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
              <Label htmlFor="confirmPassword">Confirm New Password</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Confirm new password"
                  autoComplete="new-password"
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3"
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
                <IconLoader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Change Password
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Phone Number */}
      <Card>
        <CardHeader>
          <CardTitle>Phone Number</CardTitle>
          <CardDescription>
            {hasValidPhone
              ? "Update or remove your phone number"
              : "Add a phone number for account recovery"}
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
                    Current phone number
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
                    <IconLoader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Remove
                </Button>
              </div>
            </div>
          )}

          {/* Phone input form */}
          <form action={phoneAction} className="space-y-4">
            <div className="space-y-2">
              <Label>{hasValidPhone ? "New Phone Number" : "Phone Number"}</Label>
              <PhoneInput
                value={phoneInputValue}
                onChange={setPhoneInputValue}
                defaultCountry="SA"
                name="phone"
                placeholder="Enter phone number"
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
                <IconLoader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {hasValidPhone ? "Update Phone" : "Add Phone"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Social Authentication */}
      <Card>
        <CardHeader>
          <CardTitle>Connected Accounts</CardTitle>
          <CardDescription>
            Link your account with social providers
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                G
              </div>
              <div>
                <p className="text-sm font-medium">Google</p>
                <p className="text-xs text-muted-foreground">Not connected</p>
              </div>
            </div>
            <Button variant="outline" size="sm" disabled>
              Coming Soon
            </Button>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                M
              </div>
              <div>
                <p className="text-sm font-medium">Microsoft</p>
                <p className="text-xs text-muted-foreground">Not connected</p>
              </div>
            </div>
            <Button variant="outline" size="sm" disabled>
              Coming Soon
            </Button>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                A
              </div>
              <div>
                <p className="text-sm font-medium">Apple</p>
                <p className="text-xs text-muted-foreground">Not connected</p>
              </div>
            </div>
            <Button variant="outline" size="sm" disabled>
              Coming Soon
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Two-Factor Authentication */}
      <Card>
        <CardHeader>
          <CardTitle>Two-Factor Authentication</CardTitle>
          <CardDescription>
            Add an extra layer of security to your account
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Email 2FA</p>
              <p className="text-xs text-muted-foreground">
                Receive a code via email when logging in
              </p>
            </div>
            <Badge variant="secondary">Disabled</Badge>
          </div>
          <Button variant="outline" disabled>
            Coming Soon
          </Button>
        </CardContent>
      </Card>

      {/* Delete Account */}
      <Card className="border-destructive">
        <CardHeader>
          <CardTitle>Delete Account</CardTitle>
          <CardDescription>
            Permanently delete your account and all data
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" disabled>
            Delete Account
          </Button>
          <p className="text-xs text-muted-foreground mt-2">
            Account deletion is not currently available
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
