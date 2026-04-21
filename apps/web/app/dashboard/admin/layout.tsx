import { redirect } from 'next/navigation';
import Link from 'next/link';
import { isAdmin } from '@/lib/queries/admin';

const NAV_ITEMS = [
  { href: '/dashboard/admin', label: 'Overview' },
  { href: '/dashboard/admin/users', label: 'Users' },
  { href: '/dashboard/admin/pipeline', label: 'Pipeline' },
  { href: '/dashboard/admin/costs', label: 'Costs' },
  { href: '/dashboard/admin/tables', label: 'Tables' },
  { href: '/dashboard/ai/sandbox', label: 'Sandbox' },
];

function getExternalLinks() {
  const links: { label: string; url: string }[] = [];

  const litellm = process.env.ADMIN_LITELLM_UI_URL || process.env.LITELLM_URL;
  if (litellm) links.push({ label: 'LiteLLM UI', url: litellm.replace(/\/+$/, '') + '/ui' });

  const prefect = process.env.ADMIN_PREFECT_UI_URL || process.env.PREFECT_API_URL;
  if (prefect) links.push({ label: 'Prefect UI', url: prefect.replace(/\/api\/?$/, '') });

  const supabase = process.env.ADMIN_SUPABASE_STUDIO_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (supabase) links.push({ label: 'Supabase Studio', url: supabase.replace(/:54321\/?$/, ':54323') });

  return links;
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await isAdmin();
  if (!admin) {
    redirect('/dashboard');
  }

  const externalLinks = getExternalLinks();

  return (
    <div className="flex h-full">
      {/* Sidebar */}
      <nav className="w-48 shrink-0 border-e bg-muted/30 p-4">
        <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Admin
        </h2>
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="block rounded-md px-3 py-2 text-sm hover:bg-muted transition-colors"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        {externalLinks.length > 0 && (
          <div className="mt-6 border-t pt-4">
            <p className="text-[10px] text-muted-foreground">External</p>
            <ul className="mt-2 space-y-1">
              {externalLinks.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-md px-3 py-2 text-sm hover:bg-muted transition-colors"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </nav>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {children}
      </div>
    </div>
  );
}
