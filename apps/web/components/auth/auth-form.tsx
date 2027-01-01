'use client';

import * as React from 'react';
import { cn } from '@workspace/ui/lib/utils';
import { Button } from '@workspace/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldError,
} from '@workspace/ui/components/field';
import { Input } from '@workspace/ui/components/input';
import { Checkbox } from '@workspace/ui/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@workspace/ui/components/dialog';
import { FloatingPaths } from '@workspace/ui/components/floating-paths';
import {
  signIn,
  signUpWithName,
  checkEmailExists,
  resetPassword,
} from '@/lib/actions/auth';
import { joinWaitlist } from '@/lib/actions/waitlist';
import { SOURCE_URL } from '@/lib/constants/site';
import { createBrowserClient } from '@workspace/supabase/client';
import { useActionState } from 'react';
import Link from 'next/link';
import { ChevronLeftIcon, Loader2Icon, CheckIcon, XIcon, EyeIcon, EyeOffIcon } from 'lucide-react';
import { useLocale } from '@/components/providers/locale-provider';
import { localizedHref } from '@/lib/i18n/routing';
import { toast } from 'sonner';
import { PhoneInput } from '@/components/phone-input';
import { BrandLogo } from '@/components/brand-logo';
import type { Value as PhoneValue } from 'react-phone-number-input';
import { detectWebView, openInBrowserHint, type WebViewDetection } from '@/lib/utils/webview-detection';

type AuthStep = 'email' | 'signup' | 'login' | 'forgot-password' | 'forgot-password-sent';

function getAuthErrorMessage(errorCode: string): string {
  const normalized = errorCode.toLowerCase();
  switch (normalized) {
    case 'missing_email':
      return 'Your verification session expired. Please sign up or sign in again.';
    case 'confirmation_failed':
      return 'Verification failed. Please request a new code and try again.';
    case 'reset_link_expired':
      return 'Reset link expired. Please request a new password reset email.';
    case 'auth_error':
      return 'Authentication failed. Please try again.';
    case 'invalid_callback':
      return 'Invalid authentication callback. Please try again.';
    case 'registration_closed':
      return 'Sign-ups are currently paused. Please check back soon.';
    default:
      return errorCode;
  }
}

export function AuthForm({ className, initialError, loginOverride = false, registrationOpen = true, demoMode = false }: { className?: string; initialError?: string; loginOverride?: boolean; registrationOpen?: boolean; demoMode?: boolean }) {
  const { t, locale } = useLocale();
  // New-account registration is paused unless it's open, or the private
  // ?login=1 override is present (lets existing users / the owner in).
  const showWaitlist = !registrationOpen && !loginOverride;
  const [step, setStep] = React.useState<AuthStep>('email');
  const [email, setEmail] = React.useState('');
  const [isCheckingEmail, setIsCheckingEmail] = React.useState(false);
  const [emailError, setEmailError] = React.useState<string | null>(null);
  const [oauthLoading, setOauthLoading] = React.useState<string | null>(null);

  // Sign up form state
  const [signUpState, signUpAction, signUpPending] = useActionState(signUpWithName, null);

  // Sign in form state
  const [signInState, signInAction, signInPending] = useActionState(signIn, null);

  // Reset password state
  const [resetState, resetAction, resetPending] = useActionState(resetPassword, null);

  // "We're offline" popup for blocked sign-ins while registration is paused.
  const [pausedOpen, setPausedOpen] = React.useState(false);
  const pausedMessage =
    signInState?.success === false ? signInState.error?._form?.[0] : undefined;
  React.useEffect(() => {
    if (signInState?.success === false && signInState.error?.paused) {
      setPausedOpen(true);
    }
  }, [signInState]);

  // Handle reset password success
  React.useEffect(() => {
    if (resetState?.success) {
      setStep('forgot-password-sent');
    }
  }, [resetState]);

  React.useEffect(() => {
    if (!initialError) return;
    toast.error(getAuthErrorMessage(initialError));
  }, [initialError]);

  const handleEmailSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEmailError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setEmailError(t('auth.emailStep.enterEmailError'));
      return;
    }

    // Basic email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setEmailError(t('auth.emailStep.invalidEmailError'));
      return;
    }

    // Block obvious test/reserved domains client-side (full check happens server-side)
    const domain = trimmedEmail.split('@')[1];
    const blockedDomains = ['test.com', 'example.com', 'example.org', 'example.net', 'localhost', 'mailinator.com', 'yopmail.com', 'tempmail.com'];
    if (domain && blockedDomains.includes(domain)) {
      setEmailError(t('auth.emailStep.disposableEmailError'));
      return;
    }

    setIsCheckingEmail(true);
    try {
      const result = await checkEmailExists(trimmedEmail);
      if (result.exists) {
        setStep('login');
      } else {
        setStep('signup');
      }
    } catch {
      setEmailError(t('auth.emailStep.checkEmailFailed'));
    } finally {
      setIsCheckingEmail(false);
    }
  };

  const handleBack = () => {
    if (step === 'forgot-password' || step === 'forgot-password-sent') {
      setStep('login');
    } else {
      setStep('email');
      setEmailError(null);
    }
  };

  const handleForgotPassword = () => {
    setStep('forgot-password');
  };

  const handleOAuthSignIn = async (provider: 'google' | 'apple' | 'azure') => {
    setOauthLoading(provider);
    try {
      const supabase = createBrowserClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        console.error('OAuth error:', error);
        setOauthLoading(null);
      }
    } catch (err) {
      console.error('OAuth error:', err);
      setOauthLoading(null);
    }
  };

  const isPending = signUpPending || signInPending || isCheckingEmail || resetPending || !!oauthLoading;

  return (
    <main className={cn("relative md:h-screen md:overflow-hidden lg:grid lg:grid-cols-2", className)}>
      {/* Left panel with background animation */}
      <div className="relative hidden h-full flex-col border-e bg-secondary p-10 lg:flex dark:bg-secondary/20">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background" />

        <div className="z-10">
          <BrandLogo height={28} />
        </div>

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
      <div className="relative flex min-h-screen flex-col justify-center p-4 overflow-hidden">
        <div
          aria-hidden
          className="-z-10 absolute inset-0 isolate opacity-60 contain-strict"
        >
          <div className="-translate-y-87.5 absolute top-0 end-0 h-320 w-140 rounded-full bg-[radial-gradient(68.54%_68.72%_at_55.02%_31.46%,--theme(--color-foreground/.06)_0,hsla(0,0%,55%,.02)_50%,--theme(--color-foreground/.01)_80%)]" />
          <div className="absolute top-0 end-0 h-320 w-60 rounded-full bg-[radial-gradient(50%_50%_at_50%_50%,--theme(--color-foreground/.04)_0,--theme(--color-foreground/.01)_80%,transparent_100%)] [translate:5%_-50%]" />
          <div className="-translate-y-87.5 absolute top-0 end-0 h-320 w-60 rounded-full bg-[radial-gradient(50%_50%_at_50%_50%,--theme(--color-foreground/.04)_0,--theme(--color-foreground/.01)_80%,transparent_100%)]" />
        </div>

        <Button asChild className="absolute top-7 start-5" variant="ghost">
          <Link href={localizedHref(locale, "/")}>
            <ChevronLeftIcon className="rtl:rotate-180" />
            {t('auth.home')}
          </Link>
        </Button>

        <div className="mx-auto w-full max-w-sm space-y-6">
          {step === 'email' && (
            showWaitlist ? (
              <WaitlistStep t={t} locale={locale} demoMode={demoMode} />
            ) : (
              <EmailStep
                email={email}
                setEmail={setEmail}
                emailError={emailError}
                onSubmit={handleEmailSubmit}
                isPending={isPending}
                onOAuthSignIn={handleOAuthSignIn}
                oauthLoading={oauthLoading}
                t={t}
              />
            )
          )}

          {step === 'signup' && (
            <SignupStep
              email={email}
              state={signUpState}
              formAction={signUpAction}
              isPending={signUpPending}
              onBack={handleBack}
              t={t}
            />
          )}

          {step === 'login' && (
            <LoginStep
              email={email}
              state={signInState}
              formAction={signInAction}
              isPending={signInPending}
              onBack={handleBack}
              onForgotPassword={handleForgotPassword}
              t={t}
            />
          )}

          {step === 'forgot-password' && (
            <ForgotPasswordStep
              email={email}
              state={resetState}
              formAction={resetAction}
              isPending={resetPending}
              onBack={handleBack}
              t={t}
            />
          )}

          {step === 'forgot-password-sent' && (
            <ForgotPasswordSentStep
              email={email}
              onBack={handleBack}
              t={t}
            />
          )}

          {!showWaitlist && (
            <p className="text-muted-foreground text-sm text-center">
              {t('auth.termsNotice')}{' '}
              <Link
                className="underline underline-offset-4 hover:text-primary"
                href="/terms"
              >
                {t('auth.termsOfService')}
              </Link>{' '}
              {t('auth.and')}{' '}
              <Link
                className="underline underline-offset-4 hover:text-primary"
                href="/privacy"
              >
                {t('auth.privacyPolicy')}
              </Link>
              .
            </p>
          )}
        </div>
      </div>

      {/* "We're offline" popup for blocked sign-ins during the pause */}
      <Dialog open={pausedOpen} onOpenChange={setPausedOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('auth.loginPaused.title')}</DialogTitle>
            <DialogDescription className="leading-relaxed">
              {pausedMessage}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setPausedOpen(false)} className="w-full">
              {t('auth.loginPaused.ok')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

// Email Step Component
/**
 * Google sign-in button with built-in webview detection. If the page is
 * loaded inside an in-app browser (Instagram, LinkedIn, X, etc.), Google's
 * "Use secure browsers" policy will block OAuth with error 403:
 * disallowed_useragent — so we hide the button and show instructions for
 * opening the page in the system browser instead.
 */
function GoogleSignInButton({
  isPending,
  oauthLoading,
  onOAuthSignIn,
  t,
}: {
  isPending: boolean;
  oauthLoading: string | null;
  onOAuthSignIn: (provider: 'google' | 'apple' | 'azure') => void;
  t: (key: string) => string;
}) {
  const [detection, setDetection] = React.useState<WebViewDetection | null>(null);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    setDetection(detectWebView());
  }, []);

  if (detection?.isWebView) {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    return (
      <div className="rounded-lg border border-amber-300/40 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2">
        <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
          Google sign-in unavailable in {detection.appName ?? 'this app'}
        </p>
        <p className="text-xs text-amber-800/90 dark:text-amber-300/90">
          {openInBrowserHint(detection)}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 w-full text-xs"
          onClick={() => {
            void navigator.clipboard.writeText(url).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            });
          }}
        >
          {copied ? 'Link copied' : 'Copy link'}
        </Button>
      </div>
    );
  }

  return (
    <Button className="w-full" size="lg" type="button" variant="outline" disabled={isPending} onClick={() => onOAuthSignIn('google')}>
      {oauthLoading === 'google' ? <Loader2Icon className="size-4 animate-spin" /> : <GoogleIcon className="size-4" />}
      {t('auth.emailStep.continueWithGoogle')}
    </Button>
  );
}

function EmailStep({
  email,
  setEmail,
  emailError,
  onSubmit,
  isPending,
  onOAuthSignIn,
  oauthLoading,
  t,
}: {
  email: string;
  setEmail: (email: string) => void;
  emailError: string | null;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  isPending: boolean;
  onOAuthSignIn: (provider: 'google' | 'apple' | 'azure') => void;
  oauthLoading: string | null;
  t: (key: string) => string;
}) {
  return (
    <>
      <div className="flex flex-col space-y-1">
        <h1 className="font-bold text-2xl tracking-wide">
          {t('auth.emailStep.title')}
        </h1>
        <p className="text-base text-muted-foreground">
          {t('auth.emailStep.subtitle')}
        </p>
      </div>

      <div className="space-y-2">
        <GoogleSignInButton
          isPending={isPending}
          oauthLoading={oauthLoading}
          onOAuthSignIn={onOAuthSignIn}
          t={t}
        />
      </div>

      <div className="flex w-full items-center justify-center">
        <div className="h-px w-full bg-border" />
        <span className="px-2 text-muted-foreground text-xs whitespace-nowrap">{t('auth.or')}</span>
        <div className="h-px w-full bg-border" />
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <Field>
          <FieldLabel htmlFor="email">{t('auth.email')}</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder={t('auth.emailStep.emailPlaceholder')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isPending}
            autoComplete="email"
            autoFocus
          />
          {emailError && <FieldError>{emailError}</FieldError>}
        </Field>

        <Button className="w-full" type="submit" disabled={isPending}>
          {isPending ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              {t('auth.emailStep.checking')}
            </>
          ) : (
            t('auth.emailStep.continueWithEmail')
          )}
        </Button>
      </form>
    </>
  );
}

// Signup Step Component (new user)
function SignupStep({
  email,
  state,
  formAction,
  isPending,
  onBack,
  t,
}: {
  email: string;
  state: Awaited<ReturnType<typeof signUpWithName>> | null;
  formAction: (formData: FormData) => void;
  isPending: boolean;
  onBack: () => void;
  t: (key: string) => string;
}) {
  const [phone, setPhone] = React.useState<PhoneValue | undefined>(undefined);
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [consent, setConsent] = React.useState(false);

  // Password requirement checks
  const hasMinLength = password.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecialChar = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password);
  const passwordsMatch = password === confirmPassword && password.length > 0;
  const allPasswordRequirementsMet = hasMinLength && hasLetter && hasNumber && hasSpecialChar;

  return (
    <>
      <div className="flex flex-col space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2 w-fit"
        >
          <ChevronLeftIcon className="size-4 rtl:rotate-180" />
          {t('auth.back')}
        </button>
        <h1 className="font-bold text-2xl tracking-wide">
          {t('auth.signupStep.title')}
        </h1>
        <p className="text-base text-muted-foreground">
          {t('auth.signupStep.subtitle')}
        </p>
      </div>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="email" value={email} />

        {state?.success === false && state.error?._form && (
          <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {state.error._form[0]}
          </div>
        )}

        {state?.success === false && (state.error as Record<string, string[]> | undefined)?.email && (
          <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {(state.error as Record<string, string[]>).email![0]}
          </div>
        )}

        <FieldGroup>
          <div className="grid grid-cols-2 gap-4">
            <Field>
              <FieldLabel htmlFor="firstName">{t('auth.signupStep.firstName')} <span className="text-destructive">*</span></FieldLabel>
              <Input
                id="firstName"
                name="firstName"
                type="text"
                placeholder={t('auth.signupStep.firstNamePlaceholder')}
                required
                disabled={isPending}
                autoFocus
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
              {state?.success === false && state.error?.firstName && (
                <FieldError>{state.error.firstName[0]}</FieldError>
              )}
            </Field>
            <Field>
              <FieldLabel htmlFor="lastName">{t('auth.signupStep.lastName')} <span className="text-destructive">*</span></FieldLabel>
              <Input
                id="lastName"
                name="lastName"
                type="text"
                placeholder={t('auth.signupStep.lastNamePlaceholder')}
                required
                disabled={isPending}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
              {state?.success === false && state.error?.lastName && (
                <FieldError>{state.error.lastName[0]}</FieldError>
              )}
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="phone">
              {t('auth.signupStep.phoneNumber')} <span className="text-destructive">*</span>
            </FieldLabel>
            <PhoneInput
              id="phone"
              name="phone"
              value={phone}
              onChange={(value) => setPhone(value)}
              defaultCountry="SA"
              placeholder={t('auth.signupStep.phonePlaceholder')}
              disabled={isPending}
            />
            {state?.success === false && state.error?.phone && (
              <FieldError>{state.error.phone[0]}</FieldError>
            )}
          </Field>

          <Field>
            <FieldLabel htmlFor="password">{t('auth.password')} <span className="text-destructive">*</span></FieldLabel>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                placeholder={t('auth.signupStep.passwordLabel')}
                required
                disabled={isPending}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pe-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOffIcon className="size-4" />
                ) : (
                  <EyeIcon className="size-4" />
                )}
              </button>
            </div>
            {state?.success === false && state.error?.password && (
              <FieldError>{state.error.password[0]}</FieldError>
            )}
            {/* Password requirements checklist */}
            {password.length > 0 && !allPasswordRequirementsMet && (
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                <PasswordRequirement met={hasMinLength} text={t('auth.signupStep.reqMinLength')} />
                <PasswordRequirement met={hasLetter} text={t('auth.signupStep.reqLetter')} />
                <PasswordRequirement met={hasNumber} text={t('auth.signupStep.reqNumber')} />
                <PasswordRequirement met={hasSpecialChar} text={t('auth.signupStep.reqSpecial')} />
              </div>
            )}
          </Field>

          <Field>
            <FieldLabel htmlFor="confirmPassword">{t('auth.signupStep.confirmPassword')} <span className="text-destructive">*</span></FieldLabel>
            <div className="relative">
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                placeholder={t('auth.signupStep.confirmPasswordLabel')}
                required
                disabled={isPending}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={cn(
                  "pe-10",
                  confirmPassword.length > 0 && (passwordsMatch && allPasswordRequirementsMet ? 'border-green-500 focus-visible:ring-green-500' : 'border-destructive focus-visible:ring-destructive')
                )}
              />
              <div className="absolute end-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {confirmPassword.length > 0 && (
                  passwordsMatch && allPasswordRequirementsMet ? (
                    <CheckIcon className="size-4 text-green-500" />
                  ) : (
                    <XIcon className="size-4 text-destructive" />
                  )
                )}
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="text-muted-foreground hover:text-foreground"
                  tabIndex={-1}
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
              <PasswordRequirement met={passwordsMatch && allPasswordRequirementsMet} text={t('auth.signupStep.reqMatch')} />
            )}
            {state?.success === false && state.error?.confirmPassword && (
              <FieldError>{state.error.confirmPassword[0]}</FieldError>
            )}
          </Field>
        </FieldGroup>

        <input type="hidden" name="dataConsent" value={consent ? 'true' : 'false'} />
        <label htmlFor="dataConsent" className="flex items-start gap-3 cursor-pointer text-sm text-muted-foreground leading-relaxed">
          <Checkbox
            id="dataConsent"
            checked={consent}
            onCheckedChange={(checked) => setConsent(checked as boolean)}
            className="mt-0.5 size-5 shrink-0"
          />
          <span>
            {t('auth.signupStep.consentNotice')}{' '}
            <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">
              {t('auth.signupStep.consentPrivacy')}
            </Link>
            {t('auth.signupStep.consentAnd')}
            <Link href="/terms" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">
              {t('auth.signupStep.consentTerms')}
            </Link>
            {t('auth.signupStep.consentSuffix')}
          </span>
        </label>

        <Button className="w-full" type="submit" disabled={isPending || !consent}>
          {isPending ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              {t('auth.signupStep.creatingAccount')}
            </>
          ) : (
            t('auth.signupStep.createAccount')
          )}
        </Button>
      </form>
    </>
  );
}

// Password requirement indicator component
function PasswordRequirement({ met, text }: { met: boolean; text: string }) {
  return (
    <div className={cn("flex items-center gap-2 text-xs", met ? "text-green-600" : "text-muted-foreground")}>
      {met ? (
        <CheckIcon className="size-3.5 shrink-0" />
      ) : (
        <XIcon className="size-3.5 shrink-0" />
      )}
      <span>{text}</span>
    </div>
  );
}

// Waitlist Step — shown on the public signup page while registration is paused.
function WaitlistStep({ t, locale, demoMode }: { t: (key: string) => string; locale: string; demoMode: boolean }) {
  const [email, setEmail] = React.useState('');
  const [status, setStatus] = React.useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      setError(t('auth.waitlist.invalidEmail'));
      return;
    }
    setStatus('submitting');
    setError(null);
    const fd = new FormData();
    fd.set('email', trimmed);
    fd.set('locale', locale);
    const res = await joinWaitlist(fd);
    if (res.success) {
      setStatus('success');
    } else {
      setStatus('error');
      setError(res.error ?? t('auth.waitlist.genericError'));
    }
  };

  if (status === 'success') {
    return (
      <div className="flex flex-col space-y-2 text-center">
        <h1 className="font-bold text-2xl tracking-wide">{t('auth.waitlist.successTitle')}</h1>
        <p className="text-base text-muted-foreground">{t('auth.waitlist.successMessage')}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col space-y-5">
      <div className="flex flex-col space-y-2 text-center">
        <h1 className="font-bold text-2xl tracking-wide">{t('auth.waitlist.title')}</h1>
        <p className="text-base text-muted-foreground">{t(demoMode ? 'demo.signupHint' : 'auth.waitlist.subtitle')}</p>
      </div>
      {demoMode && (
        <div className="space-y-2 text-center">
          <Button className="w-full" asChild>
            <a href="/demo">{t('demo.try')}</a>
          </Button>
          <Button variant="outline" className="w-full" asChild>
            <a href={SOURCE_URL} target="_blank" rel="noreferrer">{t('demo.getCode')}</a>
          </Button>
        </div>
      )}
      {/* The demo has no database to save an email in. */}
      {!demoMode && (
        <form onSubmit={handleSubmit} className="space-y-3">
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('auth.waitlist.emailPlaceholder')}
            autoComplete="email"
            required
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={status === 'submitting'}>
            {status === 'submitting' ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              t('auth.waitlist.notifyMe')
            )}
          </Button>
        </form>
      )}
      <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 text-center shadow-sm space-y-1.5">
        <p className="font-semibold text-sm">{t('auth.waitlist.forSaleTitle')}</p>
        <p className="text-sm text-muted-foreground">{t('auth.waitlist.forSaleText')}</p>
        <a
          href={`mailto:${t('auth.waitlist.forSaleEmail')}`}
          className="inline-block font-semibold text-sm text-primary hover:underline"
        >
          {t('auth.waitlist.forSaleEmail')}
        </a>
      </div>
    </div>
  );
}

// Login Step Component (existing user)
function LoginStep({
  email,
  state,
  formAction,
  isPending,
  onBack,
  onForgotPassword,
  t,
}: {
  email: string;
  state: Awaited<ReturnType<typeof signIn>> | null;
  formAction: (formData: FormData) => void;
  isPending: boolean;
  onBack: () => void;
  onForgotPassword: () => void;
  t: (key: string) => string;
}) {
  return (
    <>
      <div className="flex flex-col space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2 w-fit"
        >
          <ChevronLeftIcon className="size-4 rtl:rotate-180" />
          {t('auth.back')}
        </button>
        <h1 className="font-bold text-2xl tracking-wide">
          {t('auth.loginStep.title')}
        </h1>
        <p className="text-base text-muted-foreground">
          {t('auth.loginStep.subtitle')}
        </p>
      </div>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="email" value={email} />

        {state?.success === false && state.error?._form && !state.error?.paused && (
          <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {state.error._form[0]}
          </div>
        )}

        <FieldGroup>
          <Field>
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="password">{t('auth.password')}</FieldLabel>
              <button
                type="button"
                onClick={onForgotPassword}
                className="text-sm text-muted-foreground hover:text-primary underline-offset-4 hover:underline"
              >
                {t('auth.forgotPassword')}
              </button>
            </div>
            <Input
              id="password"
              name="password"
              type="password"
              required
              disabled={isPending}
              autoFocus
            />
            {state?.success === false && state.error?.password && (
              <FieldError>{state.error.password[0]}</FieldError>
            )}
          </Field>
        </FieldGroup>

        <Button className="w-full" type="submit" disabled={isPending}>
          {isPending ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              {t('auth.loginStep.signingIn')}
            </>
          ) : (
            t('auth.loginStep.signInButton')
          )}
        </Button>
      </form>
    </>
  );
}

// Forgot Password Step Component
function ForgotPasswordStep({
  email,
  state,
  formAction,
  isPending,
  onBack,
  t,
}: {
  email: string;
  state: Awaited<ReturnType<typeof resetPassword>> | null;
  formAction: (formData: FormData) => void;
  isPending: boolean;
  onBack: () => void;
  t: (key: string) => string;
}) {
  return (
    <>
      <div className="flex flex-col space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2 w-fit"
        >
          <ChevronLeftIcon className="size-4 rtl:rotate-180" />
          {t('auth.back')}
        </button>
        <h1 className="font-bold text-2xl tracking-wide">
          {t('auth.forgotPasswordStep.title')}
        </h1>
        <p className="text-base text-muted-foreground">
          {t('auth.forgotPasswordStep.subtitle')}
        </p>
      </div>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="email" value={email} />

        {state?.success === false && state.error?._form && (
          <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {state.error._form[0]}
          </div>
        )}

        <Button className="w-full" type="submit" disabled={isPending}>
          {isPending ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              {t('auth.forgotPasswordStep.sending')}
            </>
          ) : (
            t('auth.forgotPasswordStep.sendResetLink')
          )}
        </Button>
      </form>
    </>
  );
}

// Forgot Password Sent Step Component
function ForgotPasswordSentStep({
  email,
  onBack,
  t,
}: {
  email: string;
  onBack: () => void;
  t: (key: string) => string;
}) {
  return (
    <>
      <div className="flex flex-col space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2 w-fit"
        >
          <ChevronLeftIcon className="size-4 rtl:rotate-180" />
          {t('auth.back')}
        </button>
        <h1 className="font-bold text-2xl tracking-wide">
          {t('auth.forgotPasswordSentStep.title')}
        </h1>
        <p className="text-base text-muted-foreground">
          {t('auth.forgotPasswordSentStep.subtitle')} <span className="font-medium">{email}</span>
        </p>
      </div>

      <div className="space-y-4">
        <p className="text-sm text-muted-foreground text-center">
          {t('auth.forgotPasswordSentStep.instructions')}
        </p>

        <Button
          variant="outline"
          className="w-full"
          onClick={onBack}
        >
          {t('auth.forgotPasswordSentStep.backToSignIn')}
        </Button>
      </div>
    </>
  );
}

// Social Icons
const GoogleIcon = (props: React.ComponentProps<'svg'>) => (
  <svg viewBox="0 0 24 24" {...props}>
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

const MicrosoftIcon = (props: React.ComponentProps<'svg'>) => (
  <svg
    fill="currentColor"
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
    {...props}
  >
    <path d="M0 0h11.377v11.372H0zm12.623 0H24v11.372H12.623zM0 12.623h11.377V24H0zm12.623 0H24V24H12.623z" />
  </svg>
);

const AppleIcon = (props: React.ComponentProps<'svg'>) => (
  <svg fill="currentColor" viewBox="0 0 24 24" {...props}>
    <path d="M18.546,12.763c0.024-1.87,1.004-3.597,2.597-4.576c-1.009-1.442-2.64-2.323-4.399-2.378c-1.851-0.194-3.645,1.107-4.588,1.107c-0.961,0-2.413-1.088-3.977-1.056C6.122,5.927,4.25,7.068,3.249,8.867c-2.131,3.69-0.542,9.114,1.5,12.097c1.022,1.461,2.215,3.092,3.778,3.035c1.529-0.063,2.1-0.975,3.945-0.975c1.828,0,2.364,0.975,3.958,0.938c1.64-0.027,2.674-1.467,3.66-2.942c0.734-1.041,1.299-2.191,1.673-3.408C19.815,16.788,18.548,14.879,18.546,12.763z" />
    <path d="M15.535,3.847C16.429,2.773,16.87,1.393,16.763,0c-1.366,0.144-2.629,0.797-3.535,1.829c-0.895,1.019-1.349,2.351-1.261,3.705C13.352,5.548,14.667,4.926,15.535,3.847z" />
  </svg>
);
