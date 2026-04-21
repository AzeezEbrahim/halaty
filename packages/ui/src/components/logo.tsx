"use client";

import * as React from "react";
import { cn } from "@workspace/ui/lib/utils";

interface LogoProps extends React.ComponentProps<"div"> {
  showText?: boolean;
  iconSize?: "sm" | "md" | "lg";
}

export function Logo({ className, showText = true, iconSize = "md", ...props }: LogoProps) {
  const sizes = {
    sm: { icon: "size-6", heart: "size-3", text: "text-sm" },
    md: { icon: "size-8", heart: "size-4", text: "text-lg" },
    lg: { icon: "size-10", heart: "size-5", text: "text-xl" },
  };

  const { icon, heart, text } = sizes[iconSize];

  return (
    <div className={cn("flex items-center gap-2", className)} {...props}>
      <div className={cn("rounded-lg bg-foreground flex items-center justify-center", icon)}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn("text-background", heart)}
        >
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
      </div>
      {showText && (
        <span className={cn("font-semibold tracking-tight", text)}>Halaty</span>
      )}
    </div>
  );
}

export function LogoIcon({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-4", className)}
      {...props}
    >
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    </svg>
  );
}
