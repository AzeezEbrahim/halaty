"use client";

import { IconAlertCircle } from "@tabler/icons-react";
import { useLocale } from "@/components/providers/locale-provider";
import { ChatProvider, type ActiveProfile } from "@/components/ai-assistant/chat-provider";
import { ChatSidebar } from "@/components/ai-assistant/chat-sidebar";
import { ChatThread } from "@/components/ai-assistant/chat-thread";

export function AIAssistantPageClient({
  activeProfile,
  subscriptionTier = 'free',
}: {
  activeProfile: ActiveProfile | null;
  subscriptionTier?: string;
}) {
  const { t, direction } = useLocale();

  if (!activeProfile) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
        <IconAlertCircle className="h-12 w-12 text-muted-foreground" />
        <h2 className="text-lg font-semibold">
          {t("aiAssistant.chat.noProfile")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("aiAssistant.chat.noProfileDesc")}
        </p>
      </div>
    );
  }

  return (
    <ChatProvider activeProfile={activeProfile} subscriptionTier={subscriptionTier}>
      <div className="flex h-full overflow-hidden" dir={direction}>
        <ChatSidebar />
        <ChatThread />
      </div>
    </ChatProvider>
  );
}
