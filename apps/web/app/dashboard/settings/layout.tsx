import { SettingsNav } from "@/components/settings/settings-nav";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex justify-center p-4 lg:p-6">
      <div className="flex w-full max-w-6xl flex-col lg:flex-row lg:gap-10">
        {/* Settings sidebar - horizontal scroll on mobile/iPad, sticky sidebar on desktop */}
        <aside className="lg:w-52 lg:shrink-0 mb-4 lg:mb-0">
          <div className="lg:sticky lg:top-6">
            <h2 className="text-lg font-semibold mb-4 hidden lg:block">Settings</h2>
            <SettingsNav />
          </div>
        </aside>

        {/* Main content area */}
        <main className="flex-1 min-w-0 pb-8">
          {children}
        </main>
      </div>
    </div>
  );
}