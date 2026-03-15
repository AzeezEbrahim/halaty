import { SettingsNav } from "@/components/settings/settings-nav";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex justify-center p-6">
      <div className="flex w-full max-w-6xl gap-10">
        {/* Settings sidebar - sticky at top */}
        <aside className="w-52 shrink-0">
          <div className="sticky top-6">
            <h2 className="text-lg font-semibold mb-4">Settings</h2>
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