"use client";

import * as React from "react";

/**
 * Shared pages layout - forces English LTR regardless of user locale.
 * Shared medical reports are always displayed in English with LTR direction
 * so that doctors worldwide see a consistent layout.
 */
export default function SharedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  React.useLayoutEffect(() => {
    const html = document.documentElement;
    const prevLang = html.lang;
    const prevDir = html.dir;

    // Set flag so LocaleProvider skips overriding dir
    html.setAttribute("data-force-ltr", "");
    html.lang = "en";
    html.dir = "ltr";

    return () => {
      html.removeAttribute("data-force-ltr");
      html.lang = prevLang;
      html.dir = prevDir;
    };
  }, []);

  return <>{children}</>;
}
