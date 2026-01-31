import { Suspense } from "react";
import { OTPForm } from "@/components/otp-form";
import { Card, CardContent } from "@workspace/ui/components/card";

function OTPFormLoading() {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="space-y-4">
          <div className="h-6 w-48 mx-auto bg-muted animate-pulse rounded" />
          <div className="h-4 w-64 mx-auto bg-muted animate-pulse rounded" />
          <div className="flex justify-center gap-2 py-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-10 w-10 bg-muted animate-pulse rounded" />
            ))}
          </div>
          <div className="h-10 w-full bg-muted animate-pulse rounded" />
        </div>
      </CardContent>
    </Card>
  );
}

export default function OTPPage() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <Suspense fallback={<OTPFormLoading />}>
          <OTPForm />
        </Suspense>
      </div>
    </div>
  );
}
