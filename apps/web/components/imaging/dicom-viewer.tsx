"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { cn } from "@workspace/ui/lib/utils";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { DicomToolbar, type DicomTool } from "./dicom-toolbar";

// Dynamically import Cornerstone to avoid SSR issues
const CornerstoneComponent = dynamic(
  () => import("./cornerstone-wrapper").then((mod) => mod.CornerstoneWrapper),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center h-full bg-black">
        <div className="text-center space-y-4">
          <Skeleton className="h-8 w-8 mx-auto rounded-full" />
          <p className="text-sm text-muted-foreground">Loading DICOM viewer...</p>
        </div>
      </div>
    ),
  }
);

interface DicomViewerProps {
  fileUrls: string[];
  className?: string;
}

export function DicomViewer({ fileUrls, className }: DicomViewerProps) {
  const [activeTool, setActiveTool] = React.useState<DicomTool>(null);
  const [isInverted, setIsInverted] = React.useState(false);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [currentFrame, setCurrentFrame] = React.useState(0);
  const [totalFrames, setTotalFrames] = React.useState(1);
  const viewerRef = React.useRef<{
    setTool: (tool: DicomTool) => void;
    setInvert: (inverted: boolean) => void;
    setFrame: (frame: number) => void;
    play: () => void;
    pause: () => void;
    reset: () => void;
  } | null>(null);

  const handleToolChange = (tool: DicomTool) => {
    setActiveTool(tool);
    viewerRef.current?.setTool(tool);
  };

  const handleInvertChange = (inverted: boolean) => {
    setIsInverted(inverted);
    viewerRef.current?.setInvert(inverted);
  };

  const handlePlayChange = (playing: boolean) => {
    setIsPlaying(playing);
    if (playing) {
      viewerRef.current?.play();
    } else {
      viewerRef.current?.pause();
    }
  };

  const handleFrameChange = (frame: number) => {
    setCurrentFrame(frame);
    viewerRef.current?.setFrame(frame);
  };

  const handleReset = () => {
    setActiveTool(null);
    setIsInverted(false);
    setIsPlaying(false);
    setCurrentFrame(0);
    viewerRef.current?.reset();
  };

  const handleViewerLoad = React.useCallback(
    (api: typeof viewerRef.current, frames: number) => {
      viewerRef.current = api;
      setTotalFrames(frames);
    },
    []
  );

  const handleFrameUpdate = React.useCallback((frame: number) => {
    setCurrentFrame(frame);
  }, []);

  if (fileUrls.length === 0) {
    return (
      <div
        className={cn(
          "flex items-center justify-center h-full bg-muted/50 rounded-lg",
          className
        )}
      >
        <p className="text-muted-foreground">No DICOM files to display</p>
      </div>
    );
  }

  return (
    <div className={cn("relative flex flex-col h-full", className)}>
      {/* Toolbar */}
      <DicomToolbar
        activeTool={activeTool}
        onToolChange={handleToolChange}
        isInverted={isInverted}
        onInvertChange={handleInvertChange}
        isPlaying={isPlaying}
        onPlayChange={handlePlayChange}
        currentFrame={currentFrame}
        totalFrames={totalFrames}
        onFrameChange={handleFrameChange}
        onReset={handleReset}
        className="absolute top-4 left-1/2 -translate-x-1/2 z-10"
      />

      {/* Viewer */}
      <div className="flex-1 bg-black rounded-lg overflow-hidden">
        <CornerstoneComponent
          fileUrls={fileUrls}
          onLoad={handleViewerLoad}
          onFrameChange={handleFrameUpdate}
        />
      </div>
    </div>
  );
}
