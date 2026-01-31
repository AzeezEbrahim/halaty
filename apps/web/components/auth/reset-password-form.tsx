"use client";

import * as React from "react";
import { useActionState } from "react";
import { IconLock } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { updatePassword } from "@/lib/actions/auth";

export function ResetPasswordForm() {
  const [state, formAction, isPending] = useActionState(updatePassword, null);

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
          <IconLock className="h-6 w-6 text-primary" />
        </div>
        <CardTitle>Reset your password</CardTitle>
        <CardDescription>
          Enter your new password below. Make sure it's at least 8 characters
          long.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {state && !state.success && state.error?._form && (
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {state.error._form[0]}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="password">New Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              placeholder="••••••••"
              autoComplete="new-password"
              required
              minLength={8}
            />
            {state && !state.success && state.error?.password && (
              <p className="text-sm text-destructive">
                {state.error.password[0]}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirm Password</Label>
            <Input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              placeholder="••••••••"
              autoComplete="new-password"
              required
              minLength={8}
            />
            {state && !state.success && state.error?.confirmPassword && (
              <p className="text-sm text-destructive">
                {state.error.confirmPassword[0]}
              </p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? "Resetting..." : "Reset password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
