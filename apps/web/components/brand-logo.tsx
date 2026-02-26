'use client';

import { useLocale } from '@/components/providers/locale-provider';
import { cn } from '@workspace/ui/lib/utils';

interface BrandLogoProps {
  className?: string;
  height?: number;
}

export function BrandLogo({ className, height = 32 }: BrandLogoProps) {
  const { locale } = useLocale();

  const lightSrc = locale === 'ar' ? '/logo-black-ar.svg' : '/logo-black-en.svg';
  const darkSrc = locale === 'ar' ? '/logo-white-ar.svg' : '/logo-white-en.svg';

  return (
    <>
      <img
        src={lightSrc}
        alt="Halaty"
        width={Math.round(height * 3.5)}
        height={height}
        className={cn('dark:hidden w-auto', className)}
        style={{ height }}
      />
      <img
        src={darkSrc}
        alt="Halaty"
        width={Math.round(height * 3.5)}
        height={height}
        className={cn('hidden dark:block w-auto', className)}
        style={{ height }}
      />
    </>
  );
}
