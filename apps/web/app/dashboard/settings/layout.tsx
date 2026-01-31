import { SettingsNav } from "@/components/settings/settings-nav";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col gap-4 p-6">
      {/* Content */}
      <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
        {/* Sidebar Navigation */}
        <aside className="h-fit">
          <SettingsNav />
        </aside>

        {/* Main Content */}
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}
