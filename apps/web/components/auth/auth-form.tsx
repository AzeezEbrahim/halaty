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
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from '@workspace/ui/components/input-otp';
import { Logo } from '@workspace/ui/components/logo';
import { FloatingPaths } from '@workspace/ui/components/floating-paths';
import {
  signIn,
  signUpWithName,
  checkEmailExists,
  resetPassword,
  verifyOtp,
  resendOtp,
} from '@/lib/actions/auth';
import { useActionState } from 'react';
import Link from 'next/link';
import { ChevronLeftIcon, Loader2Icon, CheckCircle2Icon } from 'lucide-react';
import { toast } from 'sonner';

type AuthStep = 'email' | 'signup' | 'login' | 'forgot-password' | 'forgot-password-sent' | 'otp';

export function AuthForm({ className }: { className?: string }) {
  const [step, setStep] = React.useState<AuthStep>('email');
  const [email, setEmail] = React.useState('');
  const [isCheckingEmail, setIsCheckingEmail] = React.useState(false);
  const [emailError, setEmailError] = React.useState<string | null>(null);

  // Sign up form state
  const [signUpState, signUpAction, signUpPending] = useActionState(signUpWithName, null);

  // Sign in form state
  const [signInState, signInAction, signInPending] = useActionState(signIn, null);

  // Reset password state
  const [resetState, resetAction, resetPending] = useActionState(resetPassword, null);

  // OTP verification state
  const [verifyState, verifyAction, verifyPending] = useActionState(verifyOtp, null);
  const [resendState, resendAction, resendPending] = useActionState(resendOtp, null);
  const [otpValue, setOtpValue] = React.useState('');

  // Handle signUp success - switch to OTP step
  React.useEffect(() => {
    if (signUpState?.success) {
      setStep('otp');
    }
  }, [signUpState]);

  // Handle reset password success
  React.useEffect(() => {
    if (resetState?.success) {
      setStep('forgot-password-sent');
    }
  }, [resetState]);

  // Handle OTP resend feedback
  React.useEffect(() => {
    if (resendState?.success) {
      toast.success('Verification code resent to your email');
    } else if (resendState && !resendState.success && resendState.error?._form) {
      toast.error(resendState.error._form[0]);
    }
  }, [resendState]);

  // Handle OTP verify error
  React.useEffect(() => {
    if (verifyState && !verifyState.success && verifyState.error?._form) {
      toast.error(verifyState.error._form[0]);
    }
  }, [verifyState]);

  const handleEmailSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEmailError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setEmailError('Please enter your email address');
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setEmailError('Please enter a valid email address');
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
      setEmailError('Failed to check email. Please try again.');
    } finally {
      setIsCheckingEmail(false);
    }
  };

  const handleBack = () => {
    if (step === 'forgot-password' || step === 'forgot-password-sent') {
      setStep('login');
    } else if (step === 'otp') {
      setStep('signup');
      setOtpValue('');
    } else {
      setStep('email');
      setEmailError(null);
    }
  };

  const handleForgotPassword = () => {
    setStep('forgot-password');
  };

  const isPending = signUpPending || signInPending || isCheckingEmail || resetPending || verifyPending;

  return (
    <main className={cn("relative md:h-screen md:overflow-hidden lg:grid lg:grid-cols-2", className)}>
      {/* Left panel with background animation */}
      <div className="relative hidden h-full flex-col border-r bg-secondary p-10 lg:flex dark:bg-secondary/20">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background" />
        <Logo className="mr-auto" iconSize="md" />

        <div className="z-10 mt-auto">
          <blockquote className="space-y-2">
            <p className="text-xl">
              &ldquo;Keep all your family&apos;s health records organized and secure in one place.&rdquo;
            </p>
            <footer className="font-mono font-semibold text-sm">
              ~ Halaty Team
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
          <div className="-translate-y-87.5 absolute top-0 right-0 h-320 w-140 rounded-full bg-[radial-gradient(68.54%_68.72%_at_55.02%_31.46%,--theme(--color-foreground/.06)_0,hsla(0,0%,55%,.02)_50%,--theme(--color-foreground/.01)_80%)]" />
          <div className="absolute top-0 right-0 h-320 w-60 rounded-full bg-[radial-gradient(50%_50%_at_50%_50%,--theme(--color-foreground/.04)_0,--theme(--color-foreground/.01)_80%,transparent_100%)] [translate:5%_-50%]" />
          <div className="-translate-y-87.5 absolute top-0 right-0 h-320 w-60 rounded-full bg-[radial-gradient(50%_50%_at_50%_50%,--theme(--color-foreground/.04)_0,--theme(--color-foreground/.01)_80%,transparent_100%)]" />
        </div>

        <Button asChild className="absolute top-7 left-5" variant="ghost">
          <Link href="/">
            <ChevronLeftIcon />
            Home
          </Link>
        </Button>

        <div className="mx-auto w-full max-w-sm space-y-6">
          <Logo className="lg:hidden" iconSize="md" />

          {step === 'email' && (
            <EmailStep
              email={email}
              setEmail={setEmail}
              emailError={emailError}
              onSubmit={handleEmailSubmit}
              isPending={isPending}
            />
          )}

          {step === 'signup' && (
            <SignupStep
              email={email}
              state={signUpState}
              formAction={signUpAction}
              isPending={signUpPending}
              onBack={handleBack}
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
            />
          )}

          {step === 'forgot-password' && (
            <ForgotPasswordStep
              email={email}
              state={resetState}
              formAction={resetAction}
              isPending={resetPending}
              onBack={handleBack}
            />
          )}

          {step === 'forgot-password-sent' && (
            <ForgotPasswordSentStep
              email={email}
              onBack={handleBack}
            />
          )}

          {step === 'otp' && (
            <OTPStep
              email={email}
              otpValue={otpValue}
              setOtpValue={setOtpValue}
              verifyState={verifyState}
              verifyAction={verifyAction}
              verifyPending={verifyPending}
              resendAction={resendAction}
              resendPending={resendPending}
              onBack={handleBack}
            />
          )}

          <p className="text-muted-foreground text-sm text-center">
            By continuing, you agree to our{' '}
            <Link
              className="underline underline-offset-4 hover:text-primary"
              href="/terms"
            >
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link
              className="underline underline-offset-4 hover:text-primary"
              href="/privacy"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </main>
  );
}

// Email Step Component
function EmailStep({
  email,
  setEmail,
  emailError,
  onSubmit,
  isPending,
}: {
  email: string;
  setEmail: (email: string) => void;
  emailError: string | null;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  isPending: boolean;
}) {
  return (
    <>
      <div className="flex flex-col space-y-1">
        <h1 className="font-bold text-2xl tracking-wide">
          Welcome to Halaty
        </h1>
        <p className="text-base text-muted-foreground">
          Sign in or create your account
        </p>
      </div>

      <div className="space-y-2">
        <Button className="w-full" size="lg" type="button" variant="outline" disabled>
          <GoogleIcon className="size-4" />
          Continue with Google
        </Button>
        <Button className="w-full" size="lg" type="button" variant="outline" disabled>
          <MicrosoftIcon className="size-4" />
          Continue with Microsoft
        </Button>
        <Button className="w-full" size="lg" type="button" variant="outline" disabled>
          <AppleIcon className="size-4" />
          Continue with Apple
        </Button>
      </div>

      <div className="flex w-full items-center justify-center">
        <div className="h-px w-full bg-border" />
        <span className="px-2 text-muted-foreground text-xs whitespace-nowrap">OR</span>
        <div className="h-px w-full bg-border" />
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <p className="text-start text-muted-foreground text-sm">
          Enter your email to continue
        </p>
        <Field>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="your.email@example.com"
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
              Checking...
            </>
          ) : (
            'Continue with Email'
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
}: {
  email: string;
  state: Awaited<ReturnType<typeof signUpWithName>> | null;
  formAction: (formData: FormData) => void;
  isPending: boolean;
  onBack: () => void;
}) {
  return (
    <>
      <div className="flex flex-col space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2 w-fit"
        >
          <ChevronLeftIcon className="size-4" />
          Back
        </button>
        <h1 className="font-bold text-2xl tracking-wide">
          Create your account
        </h1>
        <p className="text-base text-muted-foreground">
          Enter your details to get started
        </p>
      </div>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="email" value={email} />

        {state?.success === false && state.error?._form && (
          <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {state.error._form[0]}
          </div>
        )}

        <div className="rounded-md bg-muted/50 px-3 py-2 text-sm">
          <span className="text-muted-foreground">Email: </span>
          <span className="font-medium">{email}</span>
        </div>

        <FieldGroup>
          <div className="grid grid-cols-2 gap-4">
            <Field>
              <FieldLabel htmlFor="firstName">First Name</FieldLabel>
              <Input
                id="firstName"
                name="firstName"
                type="text"
                placeholder="John"
                required
                disabled={isPending}
                autoFocus
              />
              {state?.success === false && state.error?.firstName && (
                <FieldError>{state.error.firstName[0]}</FieldError>
              )}
            </Field>
            <Field>
              <FieldLabel htmlFor="lastName">Last Name</FieldLabel>
              <Input
                id="lastName"
                name="lastName"
                type="text"
                placeholder="Doe"
                required
                disabled={isPending}
              />
              {state?.success === false && state.error?.lastName && (
                <FieldError>{state.error.lastName[0]}</FieldError>
              )}
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input
              id="password"
              name="password"
              type="password"
              placeholder="At least 8 characters"
              required
              disabled={isPending}
            />
            {state?.success === false && state.error?.password && (
              <FieldError>{state.error.password[0]}</FieldError>
            )}
            <FieldDescription>
              Must be at least 8 characters long
            </FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="confirmPassword">Confirm Password</FieldLabel>
            <Input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              placeholder="Confirm your password"
              required
              disabled={isPending}
            />
            {state?.success === false && state.error?.confirmPassword && (
              <FieldError>{state.error.confirmPassword[0]}</FieldError>
            )}
          </Field>
        </FieldGroup>

        <Button className="w-full" type="submit" disabled={isPending}>
          {isPending ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              Creating account...
            </>
          ) : (
            'Create Account'
          )}
        </Button>
      </form>
    </>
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
}: {
  email: string;
  state: Awaited<ReturnType<typeof signIn>> | null;
  formAction: (formData: FormData) => void;
  isPending: boolean;
  onBack: () => void;
  onForgotPassword: () => void;
}) {
  return (
    <>
      <div className="flex flex-col space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2 w-fit"
        >
          <ChevronLeftIcon className="size-4" />
          Back
        </button>
        <h1 className="font-bold text-2xl tracking-wide">
          Welcome back
        </h1>
        <p className="text-base text-muted-foreground">
          Enter your password to sign in
        </p>
      </div>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="email" value={email} />

        {state?.success === false && state.error?._form && (
          <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {state.error._form[0]}
          </div>
        )}

        <div className="rounded-md bg-muted/50 px-3 py-2 text-sm">
          <span className="text-muted-foreground">Email: </span>
          <span className="font-medium">{email}</span>
        </div>

        <FieldGroup>
          <Field>
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <button
                type="button"
                onClick={onForgotPassword}
                className="text-sm text-muted-foreground hover:text-primary underline-offset-4 hover:underline"
              >
                Forgot password?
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
              Signing in...
            </>
          ) : (
            'Sign In'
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
}: {
  email: string;
  state: Awaited<ReturnType<typeof resetPassword>> | null;
  formAction: (formData: FormData) => void;
  isPending: boolean;
  onBack: () => void;
}) {
  return (
    <>
      <div className="flex flex-col space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2 w-fit"
        >
          <ChevronLeftIcon className="size-4" />
          Back
        </button>
        <h1 className="font-bold text-2xl tracking-wide">
          Reset your password
        </h1>
        <p className="text-base text-muted-foreground">
          We&apos;ll send you a link to reset your password
        </p>
      </div>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="email" value={email} />

        {state?.success === false && state.error?._form && (
          <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {state.error._form[0]}
          </div>
        )}

        <div className="rounded-md bg-muted/50 px-3 py-2 text-sm">
          <span className="text-muted-foreground">Email: </span>
          <span className="font-medium">{email}</span>
        </div>

        <Button className="w-full" type="submit" disabled={isPending}>
          {isPending ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              Sending...
            </>
          ) : (
            'Send Reset Link'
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
}: {
  email: string;
  onBack: () => void;
}) {
  return (
    <>
      <div className="flex flex-col items-center text-center space-y-4">
        <div className="size-16 rounded-full bg-green-500/10 flex items-center justify-center">
          <CheckCircle2Icon className="size-8 text-green-500" />
        </div>
        <div className="space-y-1">
          <h1 className="font-bold text-2xl tracking-wide">
            Check your email
          </h1>
          <p className="text-base text-muted-foreground">
            We sent a password reset link to
          </p>
          <p className="font-medium">{email}</p>
        </div>
      </div>

      <div className="space-y-4">
        <p className="text-sm text-muted-foreground text-center">
          Click the link in the email to reset your password. The link will expire in 1 hour.
        </p>

        <Button
          variant="outline"
          className="w-full"
          onClick={onBack}
        >
          Back to sign in
        </Button>
      </div>
    </>
  );
}

// OTP Step Component
function OTPStep({
  email,
  otpValue,
  setOtpValue,
  verifyState,
  verifyAction,
  verifyPending,
  resendAction,
  resendPending,
  onBack,
}: {
  email: string;
  otpValue: string;
  setOtpValue: (value: string) => void;
  verifyState: Awaited<ReturnType<typeof verifyOtp>> | null;
  verifyAction: (formData: FormData) => void;
  verifyPending: boolean;
  resendAction: (formData: FormData) => void;
  resendPending: boolean;
  onBack: () => void;
}) {
  return (
    <>
      <div className="flex flex-col space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2 w-fit"
        >
          <ChevronLeftIcon className="size-4" />
          Back
        </button>
        <h1 className="font-bold text-2xl tracking-wide">
          Enter verification code
        </h1>
        <p className="text-base text-muted-foreground">
          We sent a 6-digit code to <span className="font-medium">{email}</span>
        </p>
      </div>

      <form action={verifyAction} className="space-y-4">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="token" value={otpValue} />

        {verifyState && !verifyState.success && verifyState.error?._form && (
          <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive text-center">
            {verifyState.error._form[0]}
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

        <Button
          type="submit"
          className="w-full"
          disabled={verifyPending || otpValue.length !== 6}
        >
          {verifyPending ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              Verifying...
            </>
          ) : (
            'Verify'
          )}
        </Button>

        <div className="text-center text-sm text-muted-foreground">
          Didn&apos;t receive the code?{' '}
          <form action={resendAction} className="inline">
            <input type="hidden" name="email" value={email} />
            <button
              type="submit"
              disabled={resendPending}
              className="text-primary hover:underline disabled:opacity-50"
            >
              {resendPending ? 'Sending...' : 'Resend'}
            </button>
          </form>
        </div>
      </form>
    </>
  );
}

// Social Icons
const GoogleIcon = (props: React.ComponentProps<'svg'>) => (
  <svg
    fill="currentColor"
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
    {...props}
  >
    <path d="M12.479,14.265v-3.279h11.049c0.108,0.571,0.164,1.247,0.164,1.979c0,2.46-0.672,5.502-2.84,7.669C18.744,22.829,16.051,24,12.483,24C5.869,24,0.308,18.613,0.308,12S5.869,0,12.483,0c3.659,0,6.265,1.436,8.223,3.307L18.392,5.62c-1.404-1.317-3.307-2.341-5.913-2.341C7.65,3.279,3.873,7.171,3.873,12s3.777,8.721,8.606,8.721c3.132,0,4.916-1.258,6.059-2.401c0.927-0.927,1.537-2.251,1.777-4.059L12.479,14.265z" />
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
