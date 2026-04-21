import * as React from "react";
import { IconPlus } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode | {
    label: string;
    onClick: () => void;
  };
  secondaryAction?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  className,
}: EmptyStateProps) {
  // Check if action is a React element or an object with label/onClick
  const isActionElement = React.isValidElement(action);

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center py-12 px-4 text-center",
        className
      )}
    >
      {icon && (
        <div className="mb-4 text-muted-foreground/50">{icon}</div>
      )}
      <h3 className="text-lg font-medium text-foreground mb-1">{title}</h3>
      {description && (
        <p className="text-sm text-muted-foreground max-w-sm mb-4">
          {description}
        </p>
      )}
      {action && (
        <div className="flex flex-col sm:flex-row gap-2">
          {isActionElement ? (
            action
          ) : (
            <Button onClick={(action as { label: string; onClick: () => void }).onClick} variant="default" className="gap-2">
              <IconPlus className="h-4 w-4" />
              {(action as { label: string; onClick: () => void }).label}
            </Button>
          )}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
