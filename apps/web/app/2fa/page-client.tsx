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
import { BrandLogo } from '@/components/brand-logo';
import { FloatingPaths } from '@workspace/ui/components/floating-paths';
import posthog from 'posthog-js';
import { verify2FASignIn, resend2FACode } from '@/lib/actions/two-factor';
import { signOut } from '@/lib/actions/auth';
import { Loader2Icon, LogOutIcon } from 'lucide-react';
import { useLocale } from '@/components/providers/locale-provider';
import { toast } from 'sonner';

interface TwoFactorPageClientProps {
  maskedEmail: string;
}

export function TwoFactorPageClient({ maskedEmail }: TwoFactorPageClientProps) {
  const { t } = useLocale();
  const [otpValue, setOtpValue] = React.useState('');
  const [resendCooldown, setResendCooldown] = React.useState(0);

  const [verifyState, verifyAction, verifyPending] = useActionState(verify2FASignIn, null);
  const [resendState, resendAction, resendPending] = useActionState(resend2FACode, null);

  // Cooldown timer for resend
  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  // Handle resend feedback
  React.useEffect(() => {
    if (resendState?.success) {
      toast.success(t('twoFactorPage.codeSent'));
      setResendCooldown(60);
    } else if (resendState && !resendState.success && resendState.error?._form) {
      toast.error(resendState.error._form[0]);
    }
  }, [resendState, t]);

  // Handle verify error
  React.useEffect(() => {
    if (verifyState && !verifyState.success && verifyState.error?._form) {
      toast.error(verifyState.error._form[0]);
      setOtpValue('');
    }
  }, [verifyState]);

  const handleResend = () => {
    React.startTransition(() => {
      const formData = new FormData();
      resendAction(formData);
    });
  };

  return (
    <main className={cn('relative md:h-screen md:overflow-hidden lg:grid lg:grid-cols-2')}>
      {/* Left panel with background animation */}
      <div className="relative hidden h-full flex-col border-e bg-secondary p-10 lg:flex dark:bg-secondary/20">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background" />
        <BrandLogo height={32} className="me-auto" />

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

      {/* Right panel with 2FA form */}
      <div className="relative flex min-h-screen flex-col justify-center p-4">
        <div
          aria-hidden
          className="-z-10 absolute inset-0 isolate opacity-60 contain-strict"
        >
          <div className="-translate-y-87.5 absolute top-0 end-0 h-320 w-140 rounded-full bg-[radial-gradient(68.54%_68.72%_at_55.02%_31.46%,--theme(--color-foreground/.06)_0,hsla(0,0%,55%,.02)_50%,--theme(--color-foreground/.01)_80%)]" />
          <div className="absolute top-0 end-0 h-320 w-60 rounded-full bg-[radial-gradient(50%_50%_at_50%_50%,--theme(--color-foreground/.04)_0,--theme(--color-foreground/.01)_80%,transparent_100%)] [translate:5%_-50%]" />
          <div className="-translate-y-87.5 absolute top-0 end-0 h-320 w-60 rounded-full bg-[radial-gradient(50%_50%_at_50%_50%,--theme(--color-foreground/.04)_0,--theme(--color-foreground/.01)_80%,transparent_100%)]" />
        </div>

        <div className="mx-auto w-full max-w-sm space-y-6">
          <BrandLogo height={32} className="lg:hidden" />

          <div className="flex flex-col space-y-1">
            <h1 className="font-bold text-2xl tracking-wide">
              {t('twoFactorPage.title')}
            </h1>
            <p className="text-base text-muted-foreground">
              {t('twoFactorPage.subtitle')}{' '}
              <span className="font-medium">{maskedEmail}</span>
            </p>
          </div>

          <form action={verifyAction} className="space-y-4">
            <input type="hidden" name="code" value={otpValue} />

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
                  {t('twoFactorPage.verifying')}
                </>
              ) : (
                t('twoFactorPage.verify')
              )}
            </Button>

            <div className="text-center text-sm text-muted-foreground">
              {t('twoFactorPage.didntReceive')}{' '}
              <button
                type="button"
                onClick={handleResend}
                disabled={resendPending || resendCooldown > 0}
                className="text-primary hover:underline disabled:opacity-50"
              >
                {resendPending
                  ? t('twoFactorPage.sending')
                  : resendCooldown > 0
                    ? `${t('twoFactorPage.resend')} (${resendCooldown}s)`
                    : t('twoFactorPage.resend')}
              </button>
            </div>
          </form>

          <div className="text-center">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={async () => {
                posthog.reset();
                await signOut();
              }}
            >
              <LogOutIcon className="size-4" />
              {t('twoFactorPage.signOut')}
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
