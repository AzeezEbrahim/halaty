'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTheme } from 'next-themes';

export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { resolvedTheme } = useTheme();
  const [isNavigating, setIsNavigating] = useState(false);
  const [progress, setProgress] = useState(0);
  const isStartedRef = useRef(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Complete the progress bar when navigation finishes
  useEffect(() => {
    if (isStartedRef.current) {
      // Navigation completed - fill to 100% then hide
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setProgress(100);

      const timeout = setTimeout(() => {
        setIsNavigating(false);
        setProgress(0);
        isStartedRef.current = false;
      }, 200);

      return () => clearTimeout(timeout);
    }
  }, [pathname, searchParams]);

  const handleStart = useCallback(() => {
    // Prevent double-trigger
    if (isStartedRef.current) return;
    isStartedRef.current = true;

    setIsNavigating(true);
    setProgress(0);

    // Clear any existing interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }

    // Simulate progress
    intervalRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 90) {
          if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
          return prev;
        }
        // Slow down as we approach 90%
        const increment = Math.max(1, (90 - prev) / 10);
        return Math.min(90, prev + increment);
      });
    }, 100);
  }, []);

  useEffect(() => {
    // Listen for click events on links
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const link = target.closest('a');

      if (link && link.href && !link.target && !link.download) {
        try {
          const url = new URL(link.href, window.location.origin);

          // Only trigger for internal navigation to different path
          if (url.origin === window.location.origin && url.pathname !== pathname) {
            handleStart();
          }
        } catch {
          // Invalid URL, ignore
        }
      }
    };

    document.addEventListener('click', handleClick);

    return () => {
      document.removeEventListener('click', handleClick);
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [pathname, handleStart]);

  if (!isNavigating && progress === 0) return null;

  // Dark theme = light progress bar, Light theme = dark progress bar
  const barColor = resolvedTheme === 'dark'
    ? 'bg-white/80'
    : 'bg-black/80';

  return (
    <div className="absolute left-0 right-0 top-full h-0.5 overflow-hidden bg-transparent z-50">
      <div
        className={`h-full ${barColor} transition-all duration-200 ease-out`}
        style={{
          width: `${progress}%`,
          opacity: isNavigating || progress > 0 ? 1 : 0,
        }}
      />
    </div>
  );
}
