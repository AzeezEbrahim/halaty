import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { Card, CardContent } from "@workspace/ui/components/card";

function ForgotPasswordFormLoading() {
  return (
    <Card className="w-full max-w-md">
      <CardContent className="p-6">
        <div className="space-y-4">
          <div className="h-6 w-48 mx-auto bg-muted animate-pulse rounded" />
          <div className="h-4 w-64 mx-auto bg-muted animate-pulse rounded" />
          <div className="h-10 w-full bg-muted animate-pulse rounded" />
          <div className="h-10 w-full bg-muted animate-pulse rounded" />
        </div>
      </CardContent>
    </Card>
  );
}

export default function ForgotPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Suspense fallback={<ForgotPasswordFormLoading />}>
        <ForgotPasswordForm />
      </Suspense>
    </div>
  );
}
