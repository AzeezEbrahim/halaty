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
import {
  CheckCircle2Icon,
  CheckIcon,
  ChevronLeftIcon,
  EyeIcon,
  EyeOffIcon,
  Loader2Icon,
  XIcon,
} from 'lucide-react';
import { useLocale } from '@/components/providers/locale-provider';
import { PasswordRequirement } from '@/components/auth/password-requirement';

export function ResetPasswordClient() {
  const { t } = useLocale();
  const [state, formAction, isPending] = useActionState(updatePassword, null);
  const [success, setSuccess] = React.useState(false);

  // Local state so we can render the live requirements checklist (same UX
  // as the signup form). The values are still submitted via the form's
  // native `name` attributes — useActionState picks them up from FormData.
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);

  // Same rules the signup form enforces: 8 chars, a letter, a number, a
  // special character. The server action also validates — these are just
  // for client UX (and to disable the submit button before a doomed POST).
  const hasMinLength = password.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecialChar = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password);
  const passwordsMatch = password === confirmPassword && password.length > 0;
  const allRequirementsMet =
    hasMinLength && hasLetter && hasNumber && hasSpecialChar;
  const canSubmit = allRequirementsMet && passwordsMatch && !isPending;

  React.useEffect(() => {
    if (state?.success) {
      setSuccess(true);
    }
  }, [state]);

  return (
    <main className={cn('relative md:h-screen md:overflow-hidden lg:grid lg:grid-cols-2')}>
      {/* Left panel with background animation */}
      <div className="relative hidden h-full flex-col border-e bg-secondary p-10 lg:flex dark:bg-secondary/20">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background" />
        <div className="z-10 mt-auto">
          <blockquote className="space-y-2">
            <p className="text-xl">&ldquo;{t('auth.leftPanelQuote')}&rdquo;</p>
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
                    {t('auth.resetPasswordPage.successTitle')}
                  </h1>
                  <p className="text-base text-muted-foreground">
                    {t('auth.resetPasswordPage.successMessage')}
                  </p>
                </div>
              </div>
              <Button asChild className="w-full">
                <Link href="/signup">{t('auth.resetPasswordPage.continueToSignIn')}</Link>
              </Button>
            </>
          ) : (
            <>
              <div className="flex flex-col space-y-1">
                <h1 className="font-bold text-2xl tracking-wide">
                  {t('auth.resetPasswordPage.title')}
                </h1>
                <p className="text-base text-muted-foreground">
                  {t('auth.resetPasswordPage.description')}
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
                    <FieldLabel htmlFor="password">{t('auth.password')}</FieldLabel>
                    <div className="relative">
                      <Input
                        id="password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder={t('auth.signupStep.passwordLabel')}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        autoFocus
                        disabled={isPending}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pe-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        tabIndex={-1}
                        aria-label={showPassword ? t('auth.resetPasswordPage.hidePassword') : t('auth.resetPasswordPage.showPassword')}
                      >
                        {showPassword ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
                      </button>
                    </div>
                    {state && !state.success && state.error?.password && (
                      <FieldError>{state.error.password[0]}</FieldError>
                    )}
                    {/* Live requirements checklist — same as signup. Hidden once
                        all four are met, so a fully-valid password doesn't keep
                        showing rules. */}
                    {password.length > 0 && !allRequirementsMet && (
                      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                        <PasswordRequirement met={hasMinLength} text={t('auth.signupStep.reqMinLength')} />
                        <PasswordRequirement met={hasLetter} text={t('auth.signupStep.reqLetter')} />
                        <PasswordRequirement met={hasNumber} text={t('auth.signupStep.reqNumber')} />
                        <PasswordRequirement met={hasSpecialChar} text={t('auth.signupStep.reqSpecial')} />
                      </div>
                    )}
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="confirmPassword">
                      {t('auth.signupStep.confirmPassword')}
                    </FieldLabel>
                    <div className="relative">
                      <Input
                        id="confirmPassword"
                        name="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        placeholder={t('auth.signupStep.confirmPasswordLabel')}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        disabled={isPending}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className={cn(
                          'pe-16',
                          confirmPassword.length > 0 &&
                            (passwordsMatch && allRequirementsMet
                              ? 'border-green-500 focus-visible:ring-green-500'
                              : 'border-destructive focus-visible:ring-destructive'),
                        )}
                      />
                      <div className="absolute end-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        {confirmPassword.length > 0 &&
                          (passwordsMatch && allRequirementsMet ? (
                            <CheckIcon className="size-4 text-green-500" />
                          ) : (
                            <XIcon className="size-4 text-destructive" />
                          ))}
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          className="text-muted-foreground hover:text-foreground"
                          tabIndex={-1}
                          aria-label={showConfirmPassword ? t('auth.resetPasswordPage.hidePassword') : t('auth.resetPasswordPage.showPassword')}
                        >
                          {showConfirmPassword ? (
                            <EyeOffIcon className="size-4" />
                          ) : (
                            <EyeIcon className="size-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    {confirmPassword.length > 0 && (
                      <PasswordRequirement
                        met={passwordsMatch && allRequirementsMet}
                        text={t('auth.signupStep.reqMatch')}
                      />
                    )}
                    {state && !state.success && state.error?.confirmPassword && (
                      <FieldError>{state.error.confirmPassword[0]}</FieldError>
                    )}
                  </Field>
                </FieldGroup>

                <Button type="submit" className="w-full" disabled={!canSubmit}>
                  {isPending ? (
                    <>
                      <Loader2Icon className="size-4 animate-spin" />
                      {t('auth.resetPasswordPage.submitting')}
                    </>
                  ) : (
                    t('auth.resetPasswordPage.submit')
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
