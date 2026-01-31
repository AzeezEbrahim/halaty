"use client";

import * as React from "react";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@workspace/ui/components/input-otp";
import { verifyOtp, resendOtp } from "@/lib/actions/auth";

export function OTPForm({ ...props }: React.ComponentProps<typeof Card>) {
  const searchParams = useSearchParams();
  const email = searchParams.get("email") ?? "";

  const [otpValue, setOtpValue] = React.useState("");
  const [verifyState, verifyAction, isVerifying] = useActionState(verifyOtp, null);
  const [resendState, resendAction, isResending] = useActionState(resendOtp, null);

  // Show toast on resend success
  React.useEffect(() => {
    if (resendState?.success) {
      toast.success("Verification code resent to your email");
    } else if (resendState && !resendState.success && resendState.error?._form) {
      toast.error(resendState.error._form[0]);
    }
  }, [resendState]);

  // Show toast on verify error
  React.useEffect(() => {
    if (verifyState && !verifyState.success && verifyState.error?._form) {
      toast.error(verifyState.error._form[0]);
    }
  }, [verifyState]);

  if (!email) {
    return (
      <Card {...props}>
        <CardHeader className="text-center">
          <CardTitle>Invalid Request</CardTitle>
          <CardDescription>
            No email address provided. Please sign up again.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <a href="/signup">Go to Sign Up</a>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card {...props}>
      <CardHeader className="text-center">
        <CardTitle>Enter verification code</CardTitle>
        <CardDescription>
          We sent a 6-digit code to <span className="font-medium">{email}</span>
        </CardDescription>
      </CardHeader>
      <CardContent>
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
            disabled={isVerifying || otpValue.length !== 6}
          >
            {isVerifying ? "Verifying..." : "Verify"}
          </Button>

          <div className="text-center text-sm text-muted-foreground">
            Didn&apos;t receive the code?{" "}
            <form action={resendAction} className="inline">
              <input type="hidden" name="email" value={email} />
              <button
                type="submit"
                disabled={isResending}
                className="text-primary hover:underline disabled:opacity-50"
              >
                {isResending ? "Sending..." : "Resend"}
              </button>
            </form>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
