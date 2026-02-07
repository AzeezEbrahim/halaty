"use client";
import * as React from "react";
import { IconCheck, IconEye } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Badge } from "@workspace/ui/components/badge";

interface SelectableRecordCardProps {
  isSelected: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: string;
  badgeVariant?: "default" | "secondary" | "outline";
  date?: string | null;
  onPreview?: () => void;
}

export function SelectableRecordCard({ isSelected, onToggle, icon, title, subtitle, badge, badgeVariant = "secondary", date, onPreview }: SelectableRecordCardProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer transition-colors group",
        isSelected ? "border-primary bg-accent/50" : "border-transparent hover:bg-muted/50"
      )}
      onClick={onToggle}
    >
      <Checkbox
        checked={isSelected}
        onCheckedChange={() => onToggle()}
        onClick={(e) => e.stopPropagation()}
      />
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{title}</p>
        {subtitle && <p className="text-xs text-muted-foreground truncate">{subtitle}</p>}
      </div>
      {badge && <Badge variant={badgeVariant} className="text-xs shrink-0">{badge}</Badge>}
      {date && <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0">{date}</span>}
      {onPreview && (
        <button
          type="button"
          className="p-1 rounded-md opacity-0 group-hover:opacity-100 hover:bg-muted transition-opacity shrink-0"
          onClick={(e) => {
            e.stopPropagation();
            onPreview();
          }}
        >
          <IconEye className="h-4 w-4 text-muted-foreground" />
        </button>
      )}
      {isSelected && <IconCheck className="h-4 w-4 text-primary shrink-0" />}
    </div>
  );
}
