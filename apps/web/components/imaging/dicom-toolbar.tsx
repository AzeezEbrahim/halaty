"use client";

import * as React from "react";
import {
  IconZoomIn,
  IconZoomOut,
  IconArrowsMove,
  IconAdjustments,
  IconArrowsHorizontal,
  IconPlayerPlay,
  IconPlayerPause,
  IconRefresh,
  IconChevronLeft,
  IconChevronRight,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { Separator } from "@workspace/ui/components/separator";

export type DicomTool =
  | "zoom"
  | "pan"
  | "windowLevel"
  | "scroll"
  | null;

interface DicomToolbarProps {
  activeTool: DicomTool;
  onToolChange: (tool: DicomTool) => void;
  isInverted: boolean;
  onInvertChange: (inverted: boolean) => void;
  isPlaying: boolean;
  onPlayChange: (playing: boolean) => void;
  currentFrame: number;
  totalFrames: number;
  onFrameChange: (frame: number) => void;
  onReset: () => void;
  className?: string;
}

export function DicomToolbar({
  activeTool,
  onToolChange,
  isInverted,
  onInvertChange,
  isPlaying,
  onPlayChange,
  currentFrame,
  totalFrames,
  onFrameChange,
  onReset,
  className,
}: DicomToolbarProps) {
  const hasMultipleFrames = totalFrames > 1;

  const handlePrevFrame = () => {
    if (currentFrame > 0) {
      onFrameChange(currentFrame - 1);
    }
  };

  const handleNextFrame = () => {
    if (currentFrame < totalFrames - 1) {
      onFrameChange(currentFrame + 1);
    }
  };

  return (
    <TooltipProvider delayDuration={300}>
      <div
        className={cn(
          "flex items-center gap-1 p-2 bg-background/80 backdrop-blur-sm rounded-lg border shadow-sm",
          className
        )}
      >
        {/* Zoom Tools */}
        <div className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={activeTool === "zoom" ? "secondary" : "ghost"}
                size="icon"
                className="h-8 w-8"
                onClick={() => onToolChange(activeTool === "zoom" ? null : "zoom")}
              >
                <IconZoomIn className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Zoom (drag up/down)</TooltipContent>
          </Tooltip>
        </div>

        {/* Pan */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant={activeTool === "pan" ? "secondary" : "ghost"}
              size="icon"
              className="h-8 w-8"
              onClick={() => onToolChange(activeTool === "pan" ? null : "pan")}
            >
              <IconArrowsMove className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Pan</TooltipContent>
        </Tooltip>

        {/* Window/Level */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant={activeTool === "windowLevel" ? "secondary" : "ghost"}
              size="icon"
              className="h-8 w-8"
              onClick={() =>
                onToolChange(activeTool === "windowLevel" ? null : "windowLevel")
              }
            >
              <IconAdjustments className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Window/Level (drag to adjust)</TooltipContent>
        </Tooltip>

        <Separator orientation="vertical" className="h-6 mx-1" />

        {/* Invert */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant={isInverted ? "secondary" : "ghost"}
              size="icon"
              className="h-8 w-8"
              onClick={() => onInvertChange(!isInverted)}
            >
              <IconArrowsHorizontal className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Invert Colors</TooltipContent>
        </Tooltip>

        {/* Reset */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={onReset}
            >
              <IconRefresh className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Reset View</TooltipContent>
        </Tooltip>

        {/* Cine Controls (only show for multi-frame) */}
        {hasMultipleFrames && (
          <>
            <Separator orientation="vertical" className="h-6 mx-1" />

            <div className="flex items-center gap-1">
              {/* Previous Frame */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={handlePrevFrame}
                    disabled={currentFrame === 0 || isPlaying}
                  >
                    <IconChevronLeft className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Previous Frame</TooltipContent>
              </Tooltip>

              {/* Play/Pause */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant={isPlaying ? "secondary" : "ghost"}
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => onPlayChange(!isPlaying)}
                  >
                    {isPlaying ? (
                      <IconPlayerPause className="h-4 w-4" />
                    ) : (
                      <IconPlayerPlay className="h-4 w-4" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{isPlaying ? "Pause" : "Play"}</TooltipContent>
              </Tooltip>

              {/* Next Frame */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={handleNextFrame}
                    disabled={currentFrame === totalFrames - 1 || isPlaying}
                  >
                    <IconChevronRight className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Next Frame</TooltipContent>
              </Tooltip>

              {/* Frame Counter */}
              <span className="text-xs text-muted-foreground min-w-[4rem] text-center">
                {currentFrame + 1} / {totalFrames}
              </span>
            </div>
          </>
        )}
      </div>
    </TooltipProvider>
  );
}
