"use client";

import { useEffect, useState } from "react";
import { createBrowserClient } from "@workspace/supabase/client";
import { isDemoMode } from "@/lib/constants/demo";

interface PublicCtaState {
  ctaHref: string;
  isAuthenticated: boolean;
}

export function usePublicCta(enabled = true): PublicCtaState {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const supabase = createBrowserClient();
    let isMounted = true;

    const syncAuthState = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!isMounted) {
        return;
      }

      setIsAuthenticated(Boolean(session?.user));
    };

    void syncAuthState();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) {
        return;
      }

      setIsAuthenticated(Boolean(session?.user));
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [enabled]);

  return {
    ctaHref: isAuthenticated ? "/dashboard" : isDemoMode() ? "/demo" : "/signup",
    isAuthenticated,
  };
}
