"use client";

import * as React from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { cn } from "@workspace/ui/lib/utils";

export interface ShareReportTocItem {
  id: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface ShareReportTocProps {
  items: ShareReportTocItem[];
  activeId: string;
  onSelect: (id: string) => void;
  className?: string;
}

export function ShareReportToc({
  items,
  activeId,
  onSelect,
  className,
}: ShareReportTocProps) {
  return (
    <Card
      className={cn(
        "border-border/70 bg-card/80 shadow-lg shadow-black/5 print:hidden",
        className,
      )}
    >
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Report sections
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-0.5">
        <nav aria-label="Report sections" className="space-y-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeId;

            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(event) => {
                  event.preventDefault();
                  onSelect(item.id);
                }}
                className={cn(
                  "group flex items-center gap-3 rounded-xl border px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
                  isActive
                    ? "border-primary/20 bg-primary/10 text-primary"
                    : "border-transparent text-muted-foreground hover:border-border hover:bg-muted/50 hover:text-foreground",
                )}
                aria-current={isActive ? "location" : undefined}
              >
                <div
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors",
                    isActive
                      ? "border-primary/20 bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground group-hover:text-foreground",
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <span className="min-w-0 flex-1 truncate font-medium leading-5">
                  {item.title}
                </span>
              </a>
            );
          })}
        </nav>
      </CardContent>
    </Card>
  );
}
