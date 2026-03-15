import { IconActivity } from "@tabler/icons-react";

export function EmptyState({ message, description, icon }: { message: string; description: string; icon?: React.ReactNode }) {
  return (
    <div className="text-center py-8 text-muted-foreground">
      {icon || <IconActivity className="h-10 w-10 mx-auto mb-3 opacity-50" />}
      <p className="text-sm font-medium">{message}</p>
      <p className="text-xs mt-1">{description}</p>
    </div>
  );
}
