import { FAQ_KEYS } from "@/lib/constants/faq";

/** Common questions. `<details>` keeps the answers in the page for search engines and AI assistants. */
export function FaqSection({ t }: { t: (key: string) => string }) {
  return (
    <section className="px-6 py-24">
      <div className="mx-auto max-w-2xl">
        <h2 className="mb-10 text-center text-3xl font-semibold tracking-tight md:text-4xl">
          {t("landing.faq.title")}
        </h2>
        <div className="divide-y border-y">
          {FAQ_KEYS.map((key) => (
            <details key={key} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                <h3>{t(`landing.faq.${key}.question`)}</h3>
                <span aria-hidden className="text-xl text-muted-foreground transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 leading-relaxed text-muted-foreground">{t(`landing.faq.${key}.answer`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
