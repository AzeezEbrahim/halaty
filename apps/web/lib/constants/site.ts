/** Public source code. If you run a changed version, point this at your own repository. */
export const SOURCE_URL =
  process.env.NEXT_PUBLIC_SOURCE_URL ?? "https://github.com/AzeezEbrahim/halaty";

/** Where people can support the author. */
export const SPONSOR_URL =
  process.env.NEXT_PUBLIC_SPONSOR_URL ?? "https://buymeacoffee.com/azeez289";

/** Pricing only makes sense on a site that takes payments, which most installs don't. */
export const SHOW_PRICING =
  process.env.NEXT_PUBLIC_DEMO_MODE !== "true" && Boolean(process.env.NEXT_PUBLIC_WHOP_COMPANY_ID);

/** Spread on links that should open in a new tab. */
export const NEW_TAB = { target: "_blank", rel: "noreferrer" } as const;
