"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import {
  IconX,
  IconDownload,
  IconLayoutGrid,
  IconLayoutColumns,
  IconLayoutRows,
  IconSquare,
  IconZoomIn,
  IconHandMove,
  IconAdjustments,
  IconArrowsVertical,
  IconContrast,
  IconRefresh,
  IconPlayerPlay,
  IconPlayerPause,
  IconRadar,
  IconChevronLeft,
  IconChevronRight,
} from "@tabler/icons-react";

// Dynamically import Cornerstone to avoid SSR issues
const CornerstoneWrapper = dynamic(
  () => import("./cornerstone-wrapper").then((mod) => mod.CornerstoneWrapper),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center h-full bg-black">
        <div className="text-center space-y-4">
          <Skeleton className="h-8 w-8 mx-auto rounded-full" />
          <p className="text-sm text-zinc-400">Loading viewer...</p>
        </div>
      </div>
    ),
  }
);

type DicomTool = "zoom" | "pan" | "windowLevel" | "scroll" | null;
type ViewportLayout = "1x1" | "1x2" | "2x1" | "2x2";

interface SeriesInfo {
  id: string;
  seriesNumber: number | null;
  description: string | null;
  modality: string | null;
  instanceCount: number;
  instances: {
    id: string;
    instanceNumber: number | null;
    url: string;
  }[];
}

interface AdvancedDicomViewerProps {
  studyId: string;
  studyTitle: string;
  studyDate: string | null;
  modality: string;
  bodyPart: string | null;
  series: SeriesInfo[];
}

interface ViewportState {
  seriesIndex: number;
  activeTool: DicomTool;
  isInverted: boolean;
  isPlaying: boolean;
  currentFrame: number;
  totalFrames: number;
  api: {
    setTool: (tool: DicomTool) => void;
    setInvert: (inverted: boolean) => void;
    setFrame: (frame: number) => void;
    play: () => void;
    pause: () => void;
    reset: () => void;
  } | null;
}

function SeriesThumbnail({
  studyId,
  seriesIndex,
  isActive,
  onClick,
}: {
  studyId: string;
  seriesIndex: number;
  isActive: boolean;
  onClick: () => void;
}) {
  const [hasError, setHasError] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(true);

  if (hasError) {
    return (
      <div
        className={cn(
          "flex h-16 w-16 shrink-0 items-center justify-center rounded border-2 bg-zinc-900 cursor-pointer",
          isActive ? "border-primary" : "border-zinc-700 hover:border-zinc-500"
        )}
        onClick={onClick}
      >
        <IconRadar className="h-6 w-6 text-zinc-500" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative h-16 w-16 shrink-0 overflow-hidden rounded border-2 bg-black cursor-pointer",
        isActive ? "border-primary" : "border-zinc-700 hover:border-zinc-500"
      )}
      onClick={onClick}
    >
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900">
          <IconRadar className="h-6 w-6 text-zinc-500 animate-pulse" />
        </div>
      )}
      <Image
        src={`/api/imaging/${studyId}/thumbnail?series=${seriesIndex}`}
        alt={`Series ${seriesIndex + 1}`}
        width={64}
        height={64}
        className={cn(
          "h-full w-full object-cover transition-opacity",
          isLoading ? "opacity-0" : "opacity-100"
        )}
        onLoad={() => setIsLoading(false)}
        onError={() => {
          setHasError(true);
          setIsLoading(false);
        }}
        unoptimized
      />
    </div>
  );
}

export function AdvancedDicomViewer({
  studyId,
  studyTitle,
  studyDate,
  modality,
  bodyPart,
  series,
}: AdvancedDicomViewerProps) {
  const [layout, setLayout] = React.useState<ViewportLayout>("1x1");
  const [activeViewport, setActiveViewport] = React.useState(0);
  const [seriesPanelCollapsed, setSeriesPanelCollapsed] = React.useState(false);
  const [isDownloading, setIsDownloading] = React.useState(false);

  // Initialize viewports based on layout
  const getViewportCount = (l: ViewportLayout) => {
    switch (l) {
      case "1x1":
        return 1;
      case "1x2":
      case "2x1":
        return 2;
      case "2x2":
        return 4;
    }
  };

  const [viewports, setViewports] = React.useState<ViewportState[]>(() =>
    Array(4)
      .fill(null)
      .map((_, i) => ({
        // Ensure seriesIndex is always valid (0 if no series, otherwise bounded)
        seriesIndex: series.length > 0 ? Math.min(i, series.length - 1) : 0,
        activeTool: null,
        isInverted: false,
        isPlaying: false,
        currentFrame: 0,
        totalFrames: 1,
        api: null,
      }))
  );

  const viewportCount = getViewportCount(layout);

  // Reset API references and activeViewport when layout changes
  React.useEffect(() => {
    const newViewportCount = getViewportCount(layout);
    // If active viewport is now out of bounds, reset to 0
    setActiveViewport((prev) => (prev >= newViewportCount ? 0 : prev));
    // Reset API references since viewports will remount
    setViewports((prev) =>
      prev.map((v) => ({
        ...v,
        api: null,
        totalFrames: 1,
        currentFrame: 0,
        isPlaying: false,
      }))
    );
  }, [layout]);

  const updateViewport = (index: number, updates: Partial<ViewportState>) => {
    setViewports((prev) =>
      prev.map((v, i) => (i === index ? { ...v, ...updates } : v))
    );
  };

  const handleToolChange = (tool: DicomTool) => {
    const viewport = viewports[activeViewport];
    if (!viewport?.api) {
      console.debug("[AdvancedViewer] No API available for tool change");
      return;
    }
    try {
      viewport.api.setTool(tool);
      updateViewport(activeViewport, { activeTool: tool });
    } catch (e) {
      console.warn("[AdvancedViewer] Tool change error:", e);
    }
  };

  const handleInvertToggle = () => {
    const viewport = viewports[activeViewport];
    if (!viewport?.api) {
      console.debug("[AdvancedViewer] No API available for invert toggle");
      return;
    }
    try {
      const newValue = !viewport.isInverted;
      viewport.api.setInvert(newValue);
      updateViewport(activeViewport, { isInverted: newValue });
    } catch (e) {
      console.warn("[AdvancedViewer] Invert toggle error:", e);
    }
  };

  const handlePlayToggle = () => {
    const viewport = viewports[activeViewport];
    if (!viewport?.api) {
      console.debug("[AdvancedViewer] No API available for play toggle");
      return;
    }
    try {
      if (viewport.isPlaying) {
        viewport.api.pause();
      } else {
        viewport.api.play();
      }
      updateViewport(activeViewport, { isPlaying: !viewport.isPlaying });
    } catch (e) {
      console.warn("[AdvancedViewer] Play toggle error:", e);
    }
  };

  const handleReset = () => {
    const viewport = viewports[activeViewport];
    if (!viewport?.api) {
      console.debug("[AdvancedViewer] No API available for reset");
      return;
    }
    try {
      viewport.api.reset();
      updateViewport(activeViewport, {
        activeTool: null,
        isInverted: false,
        isPlaying: false,
        currentFrame: 0,
      });
    } catch (e) {
      console.warn("[AdvancedViewer] Reset error:", e);
    }
  };

  const handleSeriesSelect = (seriesIndex: number) => {
    // Ensure series index is valid
    if (seriesIndex < 0 || seriesIndex >= series.length) {
      console.warn("[AdvancedViewer] Invalid series index:", seriesIndex);
      return;
    }
    updateViewport(activeViewport, {
      seriesIndex,
      currentFrame: 0,
      isPlaying: false,
      // Clear API since the viewport will reload with new series
      api: null,
      totalFrames: 1,
    });
  };

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      const response = await fetch(`/api/imaging/${studyId}/download`);
      if (!response.ok) throw new Error("Download failed");

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${studyTitle || "imaging-study"}.zip`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error("Download error:", error);
    } finally {
      setIsDownloading(false);
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const activeVp = viewports[activeViewport];

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 bg-zinc-900 border-b border-zinc-800">
        {/* Left section - Study info */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild className="text-zinc-400 hover:text-white">
            <Link href={`/dashboard/imaging/${studyId}`}>
              <IconX className="h-5 w-5" />
            </Link>
          </Button>
          <div className="text-sm">
            <p className="font-medium text-white">{studyTitle}</p>
            <p className="text-zinc-400">
              {modality} • {formatDate(studyDate)}
              {bodyPart && ` • ${bodyPart}`}
            </p>
          </div>
        </div>

        {/* Center section - Tools */}
        <div className="flex items-center gap-1 bg-zinc-800 rounded-lg p-1">
          <TooltipProvider delayDuration={0}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "h-8 w-8 text-zinc-400 hover:text-white",
                    activeVp?.activeTool === "zoom" && "bg-zinc-700 text-white"
                  )}
                  onClick={() => handleToolChange("zoom")}
                >
                  <IconZoomIn className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Zoom</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "h-8 w-8 text-zinc-400 hover:text-white",
                    activeVp?.activeTool === "pan" && "bg-zinc-700 text-white"
                  )}
                  onClick={() => handleToolChange("pan")}
                >
                  <IconHandMove className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Pan</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "h-8 w-8 text-zinc-400 hover:text-white",
                    activeVp?.activeTool === "windowLevel" && "bg-zinc-700 text-white"
                  )}
                  onClick={() => handleToolChange("windowLevel")}
                >
                  <IconAdjustments className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Window/Level</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "h-8 w-8 text-zinc-400 hover:text-white",
                    activeVp?.activeTool === "scroll" && "bg-zinc-700 text-white"
                  )}
                  onClick={() => handleToolChange("scroll")}
                >
                  <IconArrowsVertical className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Scroll</TooltipContent>
            </Tooltip>

            <div className="w-px h-6 bg-zinc-700 mx-1" />

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "h-8 w-8 text-zinc-400 hover:text-white",
                    activeVp?.isInverted && "bg-zinc-700 text-white"
                  )}
                  onClick={handleInvertToggle}
                >
                  <IconContrast className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Invert</TooltipContent>
            </Tooltip>

            {activeVp && activeVp.totalFrames > 1 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-8 w-8 text-zinc-400 hover:text-white",
                      activeVp.isPlaying && "bg-zinc-700 text-white"
                    )}
                    onClick={handlePlayToggle}
                  >
                    {activeVp.isPlaying ? (
                      <IconPlayerPause className="h-4 w-4" />
                    ) : (
                      <IconPlayerPlay className="h-4 w-4" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{activeVp.isPlaying ? "Pause" : "Play"}</TooltipContent>
              </Tooltip>
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-zinc-400 hover:text-white"
                  onClick={handleReset}
                >
                  <IconRefresh className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Reset</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>

        {/* Right section - Layout & Download */}
        <div className="flex items-center gap-2">
          <TooltipProvider delayDuration={0}>
            <div className="flex items-center gap-1 bg-zinc-800 rounded-lg p-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-8 w-8 text-zinc-400 hover:text-white",
                      layout === "1x1" && "bg-zinc-700 text-white"
                    )}
                    onClick={() => setLayout("1x1")}
                  >
                    <IconSquare className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Single View</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-8 w-8 text-zinc-400 hover:text-white",
                      layout === "1x2" && "bg-zinc-700 text-white"
                    )}
                    onClick={() => setLayout("1x2")}
                  >
                    <IconLayoutColumns className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Side by Side</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-8 w-8 text-zinc-400 hover:text-white",
                      layout === "2x1" && "bg-zinc-700 text-white"
                    )}
                    onClick={() => setLayout("2x1")}
                  >
                    <IconLayoutRows className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Stacked</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-8 w-8 text-zinc-400 hover:text-white",
                      layout === "2x2" && "bg-zinc-700 text-white"
                    )}
                    onClick={() => setLayout("2x2")}
                  >
                    <IconLayoutGrid className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>2x2 Grid</TooltipContent>
              </Tooltip>
            </div>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-zinc-400 hover:text-white"
                  onClick={handleDownload}
                  disabled={isDownloading}
                >
                  <IconDownload className={cn("h-4 w-4", isDownloading && "animate-pulse")} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Download DICOM</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>

      {/* Main content area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Series panel */}
        <div
          className={cn(
            "flex flex-col bg-zinc-900 border-r border-zinc-800 transition-all duration-200",
            seriesPanelCollapsed ? "w-0" : "w-[200px]"
          )}
        >
          {!seriesPanelCollapsed && (
            <>
              <div className="flex items-center justify-between px-3 py-2 border-b border-zinc-800">
                <span className="text-xs font-medium text-zinc-400 uppercase tracking-wide">
                  Series ({series.length})
                </span>
              </div>
              <ScrollArea className="flex-1">
                <div className="p-2 space-y-2">
                  {series.map((s, index) => (
                    <div
                      key={s.id}
                      className={cn(
                        "p-2 rounded-lg cursor-pointer transition-colors",
                        viewports[activeViewport]?.seriesIndex === index
                          ? "bg-zinc-800"
                          : "hover:bg-zinc-800/50"
                      )}
                      onClick={() => handleSeriesSelect(index)}
                    >
                      <div className="flex items-center gap-2">
                        <SeriesThumbnail
                          studyId={studyId}
                          seriesIndex={index}
                          isActive={viewports[activeViewport]?.seriesIndex === index}
                          onClick={() => handleSeriesSelect(index)}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-white truncate">
                            {s.description || `Series ${s.seriesNumber || index + 1}`}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {s.instanceCount} image{s.instanceCount !== 1 ? "s" : ""}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </>
          )}
        </div>

        {/* Panel toggle */}
        <button
          className="flex items-center justify-center w-4 bg-zinc-900 border-r border-zinc-800 hover:bg-zinc-800 transition-colors"
          onClick={() => setSeriesPanelCollapsed(!seriesPanelCollapsed)}
        >
          {seriesPanelCollapsed ? (
            <IconChevronRight className="h-3 w-3 text-zinc-500" />
          ) : (
            <IconChevronLeft className="h-3 w-3 text-zinc-500" />
          )}
        </button>

        {/* Viewport grid */}
        <div
          className={cn(
            "flex-1 grid gap-1 p-1",
            layout === "1x1" && "grid-cols-1 grid-rows-1",
            layout === "1x2" && "grid-cols-2 grid-rows-1",
            layout === "2x1" && "grid-cols-1 grid-rows-2",
            layout === "2x2" && "grid-cols-2 grid-rows-2"
          )}
        >
          {Array.from({ length: viewportCount }).map((_, index) => {
            const viewport = viewports[index];
            // Safely get series index with bounds checking
            const seriesIndex = Math.min(viewport?.seriesIndex ?? 0, Math.max(0, series.length - 1));
            const seriesInfo = series.length > 0 ? series[seriesIndex] : null;
            const instanceUrls = seriesInfo?.instances.map((i) => i.url) ?? [];

            // Create a stable key that only changes when the series actually changes
            // This prevents unnecessary remounts when other viewport state changes
            const viewportKey = `vp-${index}-${seriesInfo?.id ?? 'empty'}`;

            return (
              <div
                key={index}
                className={cn(
                  "relative bg-black rounded overflow-hidden",
                  activeViewport === index && viewportCount > 1 && "ring-2 ring-primary"
                )}
                onClick={() => setActiveViewport(index)}
              >
                {/* Viewport info overlay - top left */}
                <div className="absolute top-2 left-2 z-10 text-xs text-zinc-300 font-mono pointer-events-none">
                  <p>{seriesInfo?.description || `Series ${seriesIndex + 1}`}</p>
                  {seriesInfo?.modality && <p>{seriesInfo.modality}</p>}
                </div>

                {/* Frame counter - bottom left */}
                <div className="absolute bottom-2 left-2 z-10 text-xs text-zinc-300 font-mono pointer-events-none">
                  {viewport && viewport.totalFrames > 1 && (
                    <p>
                      {viewport.currentFrame + 1}/{viewport.totalFrames}
                    </p>
                  )}
                </div>

                {/* DICOM Viewer */}
                {instanceUrls.length > 0 ? (
                  <CornerstoneWrapper
                    key={viewportKey}
                    fileUrls={instanceUrls}
                    onLoad={(api, frames) => {
                      updateViewport(index, {
                        api: api as ViewportState["api"],
                        totalFrames: frames,
                      });
                    }}
                    onFrameChange={(frame) => {
                      updateViewport(index, { currentFrame: frame });
                    }}
                  />
                ) : (
                  <div className="flex items-center justify-center h-full">
                    <p className="text-zinc-500">{series.length === 0 ? "No series available" : "No images in this series"}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom series strip */}
      <div className="flex items-center gap-2 px-4 py-2 bg-zinc-900 border-t border-zinc-800 overflow-x-auto">
        {series.map((s, index) => (
          <div
            key={s.id}
            className={cn(
              "flex items-center gap-2 px-2 py-1 rounded cursor-pointer transition-colors shrink-0",
              viewports[activeViewport]?.seriesIndex === index
                ? "bg-primary/20 border border-primary"
                : "hover:bg-zinc-800 border border-transparent"
            )}
            onClick={() => handleSeriesSelect(index)}
          >
            <SeriesThumbnail
              studyId={studyId}
              seriesIndex={index}
              isActive={viewports[activeViewport]?.seriesIndex === index}
              onClick={() => handleSeriesSelect(index)}
            />
            <div className="text-xs">
              <p className="text-white font-medium max-w-[120px] truncate">
                {s.description || `Series ${s.seriesNumber || index + 1}`}
              </p>
              <p className="text-zinc-500">{s.instanceCount}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
