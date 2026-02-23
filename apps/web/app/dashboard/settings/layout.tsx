import { SettingsNav } from "@/components/settings/settings-nav";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col p-4 sm:p-6">
      <div className="mx-auto w-full max-w-4xl">
        {/* Navigation */}
        <nav className="mb-6">
          <SettingsNav />
        </nav>

        {/* Main Content */}
        <main>{children}</main>
      </div>
    </div>
  );
}
