'use client';

import * as React from 'react';
import { useActionState } from 'react';
import { cn } from '@workspace/ui/lib/utils';
import Link from 'next/link';
import { Button } from '@workspace/ui/components/button';
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldError,
} from '@workspace/ui/components/field';
import { Input } from '@workspace/ui/components/input';
import { FloatingPaths } from '@workspace/ui/components/floating-paths';
import { updatePassword } from '@/lib/actions/auth';
import { Loader2Icon, CheckCircle2Icon, ChevronLeftIcon } from 'lucide-react';
import { useLocale } from '@/components/providers/locale-provider';

export function ResetPasswordClient() {
  const { t } = useLocale();
  const [state, formAction, isPending] = useActionState(updatePassword, null);
  const [success, setSuccess] = React.useState(false);

  React.useEffect(() => {
    if (state?.success) {
      setSuccess(true);
    }
  }, [state]);

  return (
    <main className={cn("relative md:h-screen md:overflow-hidden lg:grid lg:grid-cols-2")}>
      {/* Left panel with background animation */}
      <div className="relative hidden h-full flex-col border-e bg-secondary p-10 lg:flex dark:bg-secondary/20">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background" />
        <div className="z-10 mt-auto">
          <blockquote className="space-y-2">
            <p className="text-xl">
              &ldquo;{t('auth.leftPanelQuote')}&rdquo;
            </p>
            <footer className="font-mono font-semibold text-sm">
              {t('auth.leftPanelAuthor')}
            </footer>
          </blockquote>
        </div>
        <div className="absolute inset-0">
          <FloatingPaths position={1} />
          <FloatingPaths position={-1} />
        </div>
      </div>

      {/* Right panel with form */}
      <div className="relative flex min-h-screen flex-col justify-center p-4">
        <div
          aria-hidden
          className="-z-10 absolute inset-0 isolate opacity-60 contain-strict"
        >
          <div className="-translate-y-87.5 absolute top-0 end-0 h-320 w-140 rounded-full bg-[radial-gradient(68.54%_68.72%_at_55.02%_31.46%,--theme(--color-foreground/.06)_0,hsla(0,0%,55%,.02)_50%,--theme(--color-foreground/.01)_80%)]" />
          <div className="absolute top-0 end-0 h-320 w-60 rounded-full bg-[radial-gradient(50%_50%_at_50%_50%,--theme(--color-foreground/.04)_0,--theme(--color-foreground/.01)_80%,transparent_100%)] [translate:5%_-50%]" />
          <div className="-translate-y-87.5 absolute top-0 end-0 h-320 w-60 rounded-full bg-[radial-gradient(50%_50%_at_50%_50%,--theme(--color-foreground/.04)_0,--theme(--color-foreground/.01)_80%,transparent_100%)]" />
        </div>

        <Button asChild className="absolute top-7 start-5" variant="ghost">
          <Link href="/">
            <ChevronLeftIcon className="rtl:rotate-180" />
            {t('auth.home')}
          </Link>
        </Button>

        <div className="mx-auto w-full max-w-sm space-y-6">
          {success ? (
            <>
              <div className="flex flex-col items-center space-y-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                  <CheckCircle2Icon className="h-6 w-6 text-primary" />
                </div>
                <div className="space-y-1 text-center">
                  <h1 className="font-bold text-2xl tracking-wide">
                    Password updated
                  </h1>
                  <p className="text-base text-muted-foreground">
                    Your password has been successfully reset. You can now sign in with your new password.
                  </p>
                </div>
              </div>
              <Button asChild className="w-full">
                <Link href="/signup">Continue to sign in</Link>
              </Button>
            </>
          ) : (
            <>
              <div className="flex flex-col space-y-1">
                <h1 className="font-bold text-2xl tracking-wide">
                  Reset your password
                </h1>
                <p className="text-base text-muted-foreground">
                  Enter your new password below. Make sure it&apos;s at least 8 characters long.
                </p>
              </div>

              <form action={formAction} className="space-y-4">
                {state && !state.success && state.error?._form && (
                  <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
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
                      autoFocus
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
                      <Loader2Icon className="size-4 animate-spin" />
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
    </main>
  );
}
