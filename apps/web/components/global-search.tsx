"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  IconSearch,
  IconFolder,
  IconRadioactive,
  IconPill,
  IconPresentation,
  IconClock,
  IconX,
  IconLoader2,
} from "@tabler/icons-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { cn } from "@workspace/ui/lib/utils";
import { useSearch } from "@/components/providers/search-provider";
import { useLocale } from "@/components/providers/locale-provider";
import { STORAGE_KEYS } from "@/lib/constants/storage-keys";

interface SearchResultItem {
  id: string;
  type: "document" | "imaging" | "medication" | "case_study";
  title: string;
  subtitle?: string;
  date?: string;
}

interface SearchResults {
  documents: SearchResultItem[];
  imaging: SearchResultItem[];
  medications: SearchResultItem[];
  caseStudies: SearchResultItem[];
  total: number;
}

// Recent searches storage key
const RECENT_SEARCHES_KEY = STORAGE_KEYS.RECENT_SEARCHES;
const MAX_RECENT_SEARCHES = 5;

// Type icons
const TYPE_ICONS = {
  document: IconFolder,
  imaging: IconRadioactive,
  medication: IconPill,
  case_study: IconPresentation,
};

// Type colors for icons
const TYPE_COLORS = {
  document: "text-blue-500",
  imaging: "text-purple-500",
  medication: "text-emerald-500",
  case_study: "text-amber-500",
};

// Type routes
const TYPE_ROUTES = {
  document: "/dashboard/documents",
  imaging: "/dashboard/imaging",
  medication: "/dashboard/medications",
  case_study: "/dashboard/case-studies",
};

export function GlobalSearch() {
  const { isOpen, closeSearch } = useSearch();
  const { t, direction, locale } = useLocale();
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);

  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<SearchResults | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [recentSearches, setRecentSearches] = React.useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  // Load recent searches from localStorage
  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
      if (stored) {
        try {
          setRecentSearches(JSON.parse(stored));
        } catch {
          // Ignore parse errors
        }
      }
    }
  }, []);

  // Focus input when opened
  React.useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 0);
      setQuery("");
      setResults(null);
      setSelectedIndex(0);
    }
  }, [isOpen]);

  // Debounced search
  React.useEffect(() => {
    if (!query.trim()) {
      setResults(null);
      return;
    }

    const timeoutId = setTimeout(async () => {
      setIsLoading(true);
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(query.trim())}`
        );
        if (response.ok) {
          const data = await response.json();
          setResults(data);
          setSelectedIndex(0);
        }
      } catch (error) {
        console.error("Search error:", error);
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [query]);

  // Save recent search
  function saveRecentSearch(searchQuery: string) {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    const newRecent = [
      trimmed,
      ...recentSearches.filter((s) => s !== trimmed),
    ].slice(0, MAX_RECENT_SEARCHES);

    setRecentSearches(newRecent);
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(newRecent));
  }

  // Clear recent searches
  function clearRecentSearches() {
    setRecentSearches([]);
    localStorage.removeItem(RECENT_SEARCHES_KEY);
  }

  // Get all results as flat array
  function getAllResults(): SearchResultItem[] {
    if (!results) return [];
    return [
      ...results.documents,
      ...results.imaging,
      ...results.medications,
      ...results.caseStudies,
    ];
  }

  // Navigate to result
  function navigateToResult(item: SearchResultItem) {
    saveRecentSearch(query);
    closeSearch();
    if (item.type === "medication") {
      router.push(TYPE_ROUTES[item.type]);
    } else {
      router.push(`${TYPE_ROUTES[item.type]}/${item.id}`);
    }
  }

  // Handle keyboard navigation
  function handleKeyDown(event: React.KeyboardEvent) {
    const allResults = getAllResults();

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setSelectedIndex((prev) =>
          prev < allResults.length - 1 ? prev + 1 : prev
        );
        break;
      case "ArrowUp":
        event.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : prev));
        break;
      case "Enter": {
        event.preventDefault();
        const selected = allResults[selectedIndex];
        if (selected) {
          navigateToResult(selected);
        } else if (query.trim() && recentSearches.length === 0) {
          // No results, but query exists - save as recent
          saveRecentSearch(query);
        }
        break;
      }
    }
  }

  // Format date
  function formatDate(dateString?: string): string {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  const hasResults = results && results.total > 0;
  const showRecentSearches = !query.trim() && recentSearches.length > 0;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeSearch()}>
      <DialogContent className="p-0 max-w-2xl top-[20%] translate-y-0" dir={direction} showCloseButton={false}>
        <DialogTitle className="sr-only">{t('common.search')}</DialogTitle>

        {/* Search Input */}
        <div className="flex items-center border-b px-4">
          <IconSearch className="h-5 w-5 text-muted-foreground flex-shrink-0" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('search.hint')}
            className="h-12 border-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-3"
            dir={direction}
          />
          {isLoading && (
            <IconLoader2 className="h-4 w-4 text-muted-foreground animate-spin flex-shrink-0" />
          )}
          {query && !isLoading && (
            <button
              onClick={() => setQuery("")}
              className="p-1 text-muted-foreground hover:text-foreground"
            >
              <IconX className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Results */}
        <div className="max-h-[400px] overflow-y-auto">
          {/* Recent Searches */}
          {showRecentSearches && (
            <div className="p-2">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {t('search.recentSearches')}
                </span>
                <button
                  onClick={clearRecentSearches}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  {t('search.clear')}
                </button>
              </div>
              {recentSearches.map((search, idx) => (
                <button
                  key={idx}
                  onClick={() => setQuery(search)}
                  className="flex items-center gap-3 w-full px-3 py-2 text-start rounded-md hover:bg-muted"
                >
                  <IconClock className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">{search}</span>
                </button>
              ))}
            </div>
          )}

          {/* Search Results */}
          {query.trim() && (
            <>
              {hasResults ? (
                <div className="p-2">
                  {/* Documents */}
                  {results.documents.length > 0 && (
                    <ResultGroup
                      title="Documents"
                      icon={IconFolder}
                      items={results.documents}
                      selectedIndex={selectedIndex}
                      baseIndex={0}
                      onSelect={navigateToResult}
                      formatDate={formatDate}
                    />
                  )}

                  {/* Imaging */}
                  {results.imaging.length > 0 && (
                    <ResultGroup
                      title="Imaging"
                      icon={IconRadioactive}
                      items={results.imaging}
                      selectedIndex={selectedIndex}
                      baseIndex={results.documents.length}
                      onSelect={navigateToResult}
                      formatDate={formatDate}
                    />
                  )}

                  {/* Medications */}
                  {results.medications.length > 0 && (
                    <ResultGroup
                      title="Medications"
                      icon={IconPill}
                      items={results.medications}
                      selectedIndex={selectedIndex}
                      baseIndex={
                        results.documents.length + results.imaging.length
                      }
                      onSelect={navigateToResult}
                      formatDate={formatDate}
                    />
                  )}

                  {/* Case Studies */}
                  {results.caseStudies.length > 0 && (
                    <ResultGroup
                      title="Case Studies"
                      icon={IconPresentation}
                      items={results.caseStudies}
                      selectedIndex={selectedIndex}
                      baseIndex={
                        results.documents.length +
                        results.imaging.length +
                        results.medications.length
                      }
                      onSelect={navigateToResult}
                      formatDate={formatDate}
                    />
                  )}
                </div>
              ) : (
                !isLoading && (
                  <div className="p-8 text-center text-muted-foreground">
                    <IconSearch className="h-8 w-8 mx-auto mb-3 opacity-50" />
                    <p>{t('search.noResults')} &quot;{query}&quot;</p>
                    <p className="text-sm mt-1">
                      {t('search.tryDifferent')}
                    </p>
                  </div>
                )
              )}
            </>
          )}

          {/* Empty State */}
          {!query.trim() && !showRecentSearches && (
            <div className="p-8 text-center text-muted-foreground">
              <IconSearch className="h-8 w-8 mx-auto mb-3 opacity-50" />
              <p>{t('search.searchAll')}</p>
              <p className="text-sm mt-1">
                {t('search.hint')}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-2 border-t text-xs text-muted-foreground">
          <div className="flex items-center gap-4">
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-muted font-mono">
                ↑↓
              </kbd>{" "}
              {t('search.navigate')}
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-muted font-mono">↵</kbd>{" "}
              {t('search.select')}
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-muted font-mono">
                Esc
              </kbd>{" "}
              {t('search.close')}
            </span>
          </div>
          {hasResults && (
            <span>
              {results.total} {results.total !== 1 ? t('search.resultsPlural') : t('search.results')}
            </span>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Result group component
interface ResultGroupProps {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  items: SearchResultItem[];
  selectedIndex: number;
  baseIndex: number;
  onSelect: (item: SearchResultItem) => void;
  formatDate: (date?: string) => string;
}

function ResultGroup({
  title,
  icon: Icon,
  items,
  selectedIndex,
  baseIndex,
  onSelect,
  formatDate,
}: ResultGroupProps) {
  return (
    <div className="mb-3">
      <div className="flex items-center gap-2 px-2 py-1">
        <Icon className={cn("h-4 w-4", items[0] ? TYPE_COLORS[items[0].type] : "text-muted-foreground")} />
        <span className="text-xs font-medium text-muted-foreground">{title}</span>
      </div>
      {items.map((item, idx) => {
        const isSelected = selectedIndex === baseIndex + idx;
        const ItemIcon = TYPE_ICONS[item.type];
        const iconColor = TYPE_COLORS[item.type];

        return (
          <button
            key={item.id}
            onClick={() => onSelect(item)}
            className={cn(
              "flex items-center gap-3 w-full px-3 py-2 text-start rounded-md",
              isSelected ? "bg-accent" : "hover:bg-muted"
            )}
          >
            <ItemIcon
              className={cn("h-4 w-4 flex-shrink-0", iconColor)}
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{item.title}</p>
              {item.subtitle && (
                <p
                  className={cn(
                    "text-xs truncate",
                    "text-muted-foreground"
                  )}
                >
                  {item.subtitle}
                </p>
              )}
            </div>
            {item.date && (
              <span
                className={cn(
                  "text-xs flex-shrink-0",
                  isSelected
                    ? "text-primary-foreground/70"
                    : "text-muted-foreground"
                )}
              >
                {formatDate(item.date)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
