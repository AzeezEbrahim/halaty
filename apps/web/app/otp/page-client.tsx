'use client';

import * as React from 'react';
import { useActionState } from 'react';
import { cn } from '@workspace/ui/lib/utils';
import { Button } from '@workspace/ui/components/button';
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from '@workspace/ui/components/input-otp';
import { FloatingPaths } from '@workspace/ui/components/floating-paths';
import { verifyOtp, resendOtp } from '@/lib/actions/auth';
import { Loader2Icon, ChevronLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { useLocale } from '@/components/providers/locale-provider';
import { toast } from 'sonner';

interface OTPPageClientProps {
  email: string;
  error?: string;
}

/**
 * OTP Verification Page (Client Component)
 *
 * Full-page OTP verification UI matching the auth form design.
 */
export function OTPPageClient({ email, error }: OTPPageClientProps) {
  const { t } = useLocale();
  const [otpValue, setOtpValue] = React.useState('');
  const [resendCooldown, setResendCooldown] = React.useState(0);

  // OTP verification state
  const [verifyState, verifyAction, verifyPending] = useActionState(verifyOtp, null);
  const [resendState, resendAction, resendPending] = useActionState(resendOtp, null);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((current) => current - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  // Show initial error if passed via URL
  React.useEffect(() => {
    if (error) {
      toast.error(error);
    }
  }, [error]);

  // Handle OTP resend feedback
  React.useEffect(() => {
    if (resendState?.success) {
      toast.success(t('auth.otpStep.resendSuccess'));
      setResendCooldown(60);
    } else if (resendState && !resendState.success && resendState.error?._form) {
      toast.error(resendState.error._form[0]);
    }
  }, [resendState, t]);

  // Handle OTP verify error (success case is handled by server-side redirect)
  React.useEffect(() => {
    if (verifyState && !verifyState.success && verifyState.error?._form) {
      toast.error(verifyState.error._form[0]);
      setOtpValue('');
    }
  }, [verifyState]);

  // Handle resend click - create FormData and call action
  const handleResend = () => {
    React.startTransition(() => {
      const formData = new FormData();
      formData.append('email', email);
      resendAction(formData);
    });
  };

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
          {/* OTP Step */}
          <div className="flex flex-col space-y-1">
            <Button asChild variant="ghost" size="sm" className="-ms-3 w-fit">
              <Link href="/signup">
                <ChevronLeftIcon className="size-4 rtl:rotate-180" />
                {t('auth.back')}
              </Link>
            </Button>
            <h1 className="font-bold text-2xl tracking-wide">
              {t('auth.otpStep.title')}
            </h1>
            <p className="text-base text-muted-foreground">
              {t('auth.otpStep.subtitle')} <span className="font-medium">{email}</span>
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
                  {t('auth.otpStep.verifying')}
                </>
              ) : (
                t('auth.otpStep.verify')
              )}
            </Button>

            <div className="text-center text-sm text-muted-foreground">
              {t('auth.otpStep.didntReceive')}{' '}
              <button
                type="button"
                onClick={handleResend}
                disabled={resendPending || resendCooldown > 0}
                className="text-primary hover:underline disabled:opacity-50"
              >
                {resendPending
                  ? t('auth.otpStep.sending')
                  : resendCooldown > 0
                    ? `${t('auth.otpStep.resend')} (${resendCooldown}s)`
                    : t('auth.otpStep.resend')}
              </button>
            </div>
          </form>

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
        </div>
      </div>
    </main>
  );
}
