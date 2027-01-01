"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IconLoader2 } from "@tabler/icons-react";
import { createBrowserClient } from "@workspace/supabase/client";
import { Button } from "@workspace/ui/components/button";
import { BrandLogo } from "@/components/brand-logo";
import { useLocale } from "@/components/providers/locale-provider";

/**
 * Signs in from the visitor's browser, not the server: Supabase limits sign-ins
 * per IP address, and on the server all visitors would share one.
 */
export function DemoLogin({ email, password }: { email: string; password: string }) {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  const signIn = useCallback(async () => {
    setFailed(false);
    const { error } = await createBrowserClient().auth.signInWithPassword({ email, password });
    if (error) {
      console.error("[demo] sign-in failed:", error.message);
      setFailed(true);
      return;
    }
    // A full page load, so the server sees the new session.
    window.location.replace("/dashboard");
  }, [email, password]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void signIn();
  }, [signIn]);

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6 text-center">
      <BrandLogo height={32} />
      {failed ? (
        <>
          <p role="alert" className="max-w-sm text-muted-foreground">{t("demo.failed")}</p>
          <Button onClick={() => void signIn()}>{t("demo.retry")}</Button>
        </>
      ) : (
        <p role="status" className="flex items-center gap-2 text-muted-foreground">
          <IconLoader2 className="size-4 animate-spin" />
          {t("demo.opening")}
        </p>
      )}
    </main>
  );
}
