import { ContactSection } from "@/components/contact-section";
import { SiteFooter } from "@/components/site-footer";
import { PublicSiteNav } from "@/components/public-site-nav";

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-background">
      <PublicSiteNav />
      <main className="relative flex size-full min-h-[calc(100vh-5rem)] w-full items-center justify-center p-4 pt-28">
        <ContactSection />
      </main>
      <SiteFooter />
    </div>
  );
}