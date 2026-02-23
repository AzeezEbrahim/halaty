"use client";

import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { StarsBackground } from "@workspace/ui/components/animate-ui/components/backgrounds/stars";
import { Button } from "@workspace/ui/components/button";
import { IconArrowLeft } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";

export default function NotFound() {
  const router = useRouter();
  const { resolvedTheme } = useTheme();

  return (
    <div className="relative min-h-screen overflow-hidden">
      <StarsBackground
        starColor={resolvedTheme === "dark" ? "#FFF" : "#000"}
        className={cn(
          "absolute inset-0",
          "dark:bg-[radial-gradient(ellipse_at_bottom,_#262626_0%,_#000_100%)] bg-[radial-gradient(ellipse_at_bottom,_#f5f5f5_0%,_#fff_100%)]"
        )}
      />
      <div className="relative z-10 flex flex-col items-center justify-center min-h-screen px-4 text-center">
        <h1 className="text-[10rem] sm:text-[14rem] font-bold leading-none tracking-tighter text-foreground/10">
          404
        </h1>
        <p className="mt-2 text-lg sm:text-xl text-muted-foreground max-w-md">
          The page you&apos;re looking for might have been moved or doesn&apos;t exist.
        </p>
        <Button
          onClick={() => router.back()}
          variant="outline"
          size="lg"
          className="mt-8 gap-2"
        >
          <IconArrowLeft className="h-4 w-4" />
          Go Back
        </Button>
      </div>
    </div>
  );
}
