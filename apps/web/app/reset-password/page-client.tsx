'use client';

import * as React from 'react';
import { useActionState } from 'react';
import Link from 'next/link';
import { Button } from '@workspace/ui/components/button';
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldError,
} from '@workspace/ui/components/field';
import { Input } from '@workspace/ui/components/input';
import { Logo } from '@workspace/ui/components/logo';
import { updatePassword } from '@/lib/actions/auth';
import { Loader2Icon, CheckCircle2Icon } from 'lucide-react';

export function ResetPasswordClient() {
  const [state, formAction, isPending] = useActionState(updatePassword, null);
  const [success, setSuccess] = React.useState(false);

  // Handle success state
  React.useEffect(() => {
    if (state?.success) {
      setSuccess(true);
    }
  }, [state]);

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background">
      {/* Content */}
      <div className="w-full max-w-md px-4">
        <div className="rounded-2xl border bg-card/80 p-8 shadow-xl backdrop-blur-sm">
          {/* Logo */}
          <div className="mb-8 flex justify-center">
            <Logo className="h-10 w-auto" />
          </div>

          {success ? (
            <div className="space-y-6 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/30">
                <CheckCircle2Icon className="h-8 w-8 text-green-600 dark:text-green-400" />
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-semibold tracking-tight">
                  Password updated
                </h1>
                <p className="text-muted-foreground">
                  Your password has been successfully reset. You can now sign in with your new password.
                </p>
              </div>
              <Button asChild className="w-full">
                <Link href="/signup">Continue to sign in</Link>
              </Button>
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="mb-6 space-y-2 text-center">
                <h1 className="text-2xl font-semibold tracking-tight">
                  Reset your password
                </h1>
                <p className="text-muted-foreground">
                  Enter your new password below. Make sure it&apos;s at least 8 characters long.
                </p>
              </div>

              {/* Form */}
              <form action={formAction} className="space-y-4">
                {state && !state.success && state.error?._form && (
                  <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                    {state.error._form[0]}
                  </div>
                )}

                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="password">New Password</FieldLabel>
                    <Input
                      id="password"
                      name="password"
                      type="password"
                      placeholder="Enter new password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                    />
                    {state && !state.success && state.error?.password && (
                      <FieldError>{state.error.password[0]}</FieldError>
                    )}
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="confirmPassword">Confirm Password</FieldLabel>
                    <Input
                      id="confirmPassword"
                      name="confirmPassword"
                      type="password"
                      placeholder="Confirm new password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                    />
                    {state && !state.success && state.error?.confirmPassword && (
                      <FieldError>{state.error.confirmPassword[0]}</FieldError>
                    )}
                  </Field>
                </FieldGroup>

                <Button type="submit" className="w-full" disabled={isPending}>
                  {isPending ? (
                    <>
                      <Loader2Icon className="me-2 h-4 w-4 animate-spin" />
                      Resetting...
                    </>
                  ) : (
                    'Reset password'
                  )}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
