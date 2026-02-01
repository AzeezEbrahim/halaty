"use client";

import * as React from "react";
import { IconFileDescription, IconSettings } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";
import { Switch } from "@workspace/ui/components/switch";
import { Label } from "@workspace/ui/components/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import { Separator } from "@workspace/ui/components/separator";
import { EmptyState } from "@/components/empty-state";
import { ViewToggle, type ViewMode } from "@/components/view-toggle";
import { DocumentGridCard, defaultGridViewSettings, type GridViewSettings } from "@/components/documents/document-grid-card";
import { DocumentsDataTable } from "@/components/documents/documents-data-table";
import type { Document } from "@/lib/queries/documents";

interface DocumentsListProps {
  documents: Document[];
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  onUpload?: () => void;
  className?: string;
}

// Local storage keys for persisting settings
const GRID_SETTINGS_KEY = "halaty:documents:grid-settings";
const VIEW_MODE_KEY = "halaty:documents:view-mode";

function loadViewMode(): ViewMode {
  if (typeof window === "undefined") return "grid";
  try {
    const stored = localStorage.getItem(VIEW_MODE_KEY);
    if (stored === "list" || stored === "grid") {
      return stored;
    }
  } catch {
    // Ignore errors
  }
  return "grid";
}

function saveViewMode(mode: ViewMode) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

function loadGridSettings(): GridViewSettings {
  if (typeof window === "undefined") return defaultGridViewSettings;
  try {
    const stored = localStorage.getItem(GRID_SETTINGS_KEY);
    if (stored) {
      return { ...defaultGridViewSettings, ...JSON.parse(stored) };
    }
  } catch {
    // Ignore parse errors
  }
  return defaultGridViewSettings;
}

function saveGridSettings(settings: GridViewSettings) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GRID_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function DocumentsList({
  documents,
  onDelete,
  onBulkDelete,
  onUpload,
  className,
}: DocumentsListProps) {
  const [viewMode, setViewMode] = React.useState<ViewMode | null>(null);
  const [gridSettings, setGridSettings] = React.useState<GridViewSettings>(defaultGridViewSettings);

  // Load settings from localStorage on mount
  React.useEffect(() => {
    setViewMode(loadViewMode());
    setGridSettings(loadGridSettings());
  }, []);

  // Handle view mode change with persistence
  const handleViewModeChange = React.useCallback((mode: ViewMode) => {
    setViewMode(mode);
    saveViewMode(mode);
  }, []);

  // Save settings when they change
  const updateGridSettings = React.useCallback((updates: Partial<GridViewSettings>) => {
    setGridSettings((prev) => {
      const newSettings = { ...prev, ...updates };
      saveGridSettings(newSettings);
      return newSettings;
    });
  }, []);

  // Empty state check comes first (doesn't depend on viewMode)
  if (documents.length === 0) {
    return (
      <EmptyState
        icon={<IconFileDescription className="h-12 w-12" />}
        title="No documents yet"
        description="Upload your first medical document to get started."
        action={
          onUpload
            ? {
                label: "Upload Document",
                onClick: onUpload,
              }
            : undefined
        }
        className={className}
      />
    );
  }

  // Don't render list until we've loaded the view preference to prevent flash
  if (viewMode === null) {
    return null;
  }

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {documents.length} document{documents.length !== 1 ? "s" : ""}
        </p>
        <div className="flex items-center gap-2">
          {/* Grid view settings */}
          {viewMode === "grid" && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="icon" className="h-9 w-9">
                  <IconSettings className="h-4 w-4" />
                  <span className="sr-only">View settings</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56">
                <div className="grid gap-4">
                  <div className="space-y-2">
                    <h4 className="font-medium leading-none">Display Options</h4>
                    <p className="text-sm text-muted-foreground">
                      Toggle which fields to show in grid view.
                    </p>
                  </div>
                  <Separator />
                  <div className="grid gap-3">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="show-thumbnail" className="text-sm">
                        Thumbnail
                      </Label>
                      <Switch
                        id="show-thumbnail"
                        checked={gridSettings.showThumbnail}
                        onCheckedChange={(checked) =>
                          updateGridSettings({ showThumbnail: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="show-type" className="text-sm">
                        Document Type
                      </Label>
                      <Switch
                        id="show-type"
                        checked={gridSettings.showDocumentType}
                        onCheckedChange={(checked) =>
                          updateGridSettings({ showDocumentType: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="show-date" className="text-sm">
                        Date
                      </Label>
                      <Switch
                        id="show-date"
                        checked={gridSettings.showDate}
                        onCheckedChange={(checked) =>
                          updateGridSettings({ showDate: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="show-hospital" className="text-sm">
                        Hospital
                      </Label>
                      <Switch
                        id="show-hospital"
                        checked={gridSettings.showHospital}
                        onCheckedChange={(checked) =>
                          updateGridSettings({ showHospital: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="show-doctor" className="text-sm">
                        Doctor
                      </Label>
                      <Switch
                        id="show-doctor"
                        checked={gridSettings.showDoctor}
                        onCheckedChange={(checked) =>
                          updateGridSettings({ showDoctor: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="show-tags" className="text-sm">
                        Tags
                      </Label>
                      <Switch
                        id="show-tags"
                        checked={gridSettings.showTags}
                        onCheckedChange={(checked) =>
                          updateGridSettings({ showTags: checked })
                        }
                      />
                    </div>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          )}
          <ViewToggle view={viewMode} onViewChange={handleViewModeChange} />
        </div>
      </div>

      {viewMode === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {documents.map((doc) => (
            <DocumentGridCard
              key={doc.id}
              document={doc}
              settings={gridSettings}
              onDelete={onDelete}
            />
          ))}
        </div>
      ) : (
        <DocumentsDataTable documents={documents} onDelete={onDelete} onBulkDelete={onBulkDelete} />
      )}
    </div>
  );
}
