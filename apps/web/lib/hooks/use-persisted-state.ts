'use client';

import { useState, useEffect, useCallback } from 'react';

/**
 * A hook for persisting state to localStorage with SSR-safe hydration.
 *
 * Features:
 * - Safe for server-side rendering (returns default until hydrated)
 * - Automatic localStorage sync
 * - Type-safe with generics
 * - Error handling for storage operations
 *
 * @param key - The localStorage key
 * @param defaultValue - Default value (used during SSR and if no stored value exists)
 * @returns [value, setValue, isHydrated] - Current value, setter, and hydration status
 *
 * @example
 * ```tsx
 * const [viewMode, setViewMode, isHydrated] = usePersistedState('view-mode', 'list');
 *
 * // Optionally wait for hydration to prevent flicker
 * if (!isHydrated) return <Skeleton />;
 * ```
 */
export function usePersistedState<T>(
  key: string,
  defaultValue: T
): [T, (value: T | ((prev: T) => T)) => void, boolean] {
  const [value, setValue] = useState<T>(defaultValue);
  const [isHydrated, setIsHydrated] = useState(false);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored !== null) {
        setValue(JSON.parse(stored) as T);
      }
    } catch {
      // Ignore parse errors, keep default value
    }
    setIsHydrated(true);
  }, [key]);

  // Persist to localStorage when value changes (after hydration)
  useEffect(() => {
    if (isHydrated) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Ignore storage errors (e.g., quota exceeded)
      }
    }
  }, [key, value, isHydrated]);

  const setPersistedValue = useCallback((newValue: T | ((prev: T) => T)) => {
    setValue(newValue);
  }, []);

  return [value, setPersistedValue, isHydrated];
}

/**
 * A simplified version for string enum values (like view modes).
 * Validates that the stored value is one of the allowed values.
 *
 * @param key - The localStorage key
 * @param defaultValue - Default value
 * @param allowedValues - Array of allowed values for validation
 *
 * @example
 * ```tsx
 * const [viewMode, setViewMode] = usePersistedEnum('view-mode', 'list', ['list', 'grid']);
 * ```
 */
export function usePersistedEnum<T extends string>(
  key: string,
  defaultValue: T,
  allowedValues: readonly T[]
): [T, (value: T) => void, boolean] {
  const [value, setValue] = useState<T>(defaultValue);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored && allowedValues.includes(stored as T)) {
        setValue(stored as T);
      }
    } catch {
      // Ignore errors
    }
    setIsHydrated(true);
  }, [key, allowedValues]);

  useEffect(() => {
    if (isHydrated) {
      try {
        localStorage.setItem(key, value);
      } catch {
        // Ignore storage errors
      }
    }
  }, [key, value, isHydrated]);

  const setPersistedValue = useCallback((newValue: T) => {
    if (allowedValues.includes(newValue)) {
      setValue(newValue);
    }
  }, [allowedValues]);

  return [value, setPersistedValue, isHydrated];
}
