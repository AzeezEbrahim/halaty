# SuperDev Pro Clone – Reimplementation Plan

## Summary

**SuperDev Pro** is a Chrome/Edge extension that bundles 30+ developer and designer tools in one. This document is a plan to copy and reimplement a similar extension by inspecting the original (in Edge) and building it incrementally.

**Source reference:** [SuperDev Pro](https://superdevpro.com) | [Chrome Web Store](https://chromewebstore.google.com/detail/superdev-pro/jlkikimlceonbmfjieipbonnglnlchhl) | [Docs](https://superdevpro.com/docs)

---

## What We Captured (Browser + Website)

- The embedded Cursor browser **cannot** open `edge://extensions` or `chrome-extension://` URLs, so the live extension UI was not inspected in-session.
- The following is derived from **superdevpro.com** (web-tools, docs, and tool pages).

### All 30 Tools (by category)

| Category      | Tool                 | Description |
|---------------|----------------------|-------------|
| Development   | CSS Inspector        | Inspect and edit CSS of any element in real time. |
| Development   | Live Text Editor     | Edit text content directly on the page. |
| Typography    | Fonts Changer        | Change and preview different fonts on the page. |
| Typography    | List All Fonts       | List all fonts used on the page. |
| Design        | Color Picker         | Pick colors from any element (eyedropper). |
| Design        | Color Palette        | Extract color schemes from the page. |
| Utility       | Open Multiple URLs   | Open multiple URLs in new tabs at once. |
| Productivity  | Todo Tasks           | Personal task list/checklist. |
| SEO           | Redirect Path        | Analyze HTTP redirect paths and status codes. |
| Content       | Reader Mode          | Distraction-free reading. |
| Development   | API Tester           | REST API testing (GET, POST, PUT, DELETE). |
| Layout        | Move Element         | Drag and reposition elements. |
| Layout        | Delete Element       | Remove elements from the page. |
| Development   | Export Element       | Export element as HTML/CSS to Codepen or file. |
| Media         | Extract Images       | Download all images (IMG, backgrounds, SVGs). |
| Measurement   | Page Ruler           | Measure dimensions and distances. |
| Development   | Page Outliner        | Visualize layout with element outlines. |
| Media         | Image Replacer       | Replace images with custom ones. |
| Utility       | Take Screenshot      | Full page, visible area, or selection. |
| SEO           | SEO Meta Inspector   | Analyze meta tags, title, description. |
| Utility       | Clear Browsing Data   | Clear cache, cookies, history, storage. |
| Development   | Site Stack           | Detect technologies/frameworks. |
| Development   | Responsive Viewer    | Preview on different device sizes. |
| Performance   | Page Speed Insights  | Page performance metrics. |
| SEO           | Meta Tags Preview    | Open Graph / Twitter card preview. |
| Development   | Accessibility Tools  | Contrast, ARIA, etc. |
| Development   | Cookie Editor        | View, edit, manage cookies. |
| Data          | Table Capture        | Export tables to CSV, JSON, Excel. |
| Utility       | Email Finder         | Extract email addresses from the page. |
| Utility       | Currency Converter   | Convert currencies with live rates. |
| Analytics     | Stripe Analytics     | MRR, churn, revenue from Stripe dashboard. |
| Utility       | Save as PDF          | Save page as PDF. |
| Data          | Web Scraper          | Extract data with custom selectors. |

(Total listed on site: 30 tools; docs sometimes say “14-in-1” from an older version.)

---

## How to Inspect the Real Extension (Edge)

Because we could not open the extension in the automated browser, use Edge locally:

1. **Open the extension**
   - Edge: `edge://extensions` → find “SuperDev Pro” → ensure it’s enabled.

2. **Inspect the UI**
   - **Popup:** Click the extension icon in the toolbar.
   - **Options/side panel:** Right‑click icon → “Manage extension” or open options if available.
   - **DevTools:** Right‑click inside popup/side panel → “Inspect” to open DevTools for that context.

3. **Capture for the clone**
   - Screenshot the popup/side panel (tool list, layout, icons).
   - Note: single vs multi-page popup, side panel vs popup, keyboard shortcuts.
   - In DevTools: **Elements** tab (DOM structure), **Sources** (script structure if not minified), **Application** (storage, permissions).

4. **Optional: unpack the extension**
   - Chrome: `chrome://extensions` → Developer mode → “Pack extension” / “Load unpacked” (or copy extension folder from disk if you have it).
   - Inspect `manifest.json`, background script, content scripts, and how each tool is registered/loaded.

---

## Reimplementation Plan

### Tech choices

- **Platform:** Browser extension, **Manifest V3**, targeting **Chrome and Edge** (Chromium).
- **UI:** Popup and/or **Side Panel** (MV3-friendly). Use a small framework (e.g. React + Vite) for popup/options; keep content scripts minimal or vanilla if preferred.
- **Stack (suggestion):** TypeScript, Vite, React (or Lit), Tailwind/shadcn-style CSS. Shared core for “tools” (each tool = one module).

### Architecture (high level)

```
extension/
├── manifest.json          # MV3, permissions, side_panel / action
├── src/
│   ├── background/        # Service worker (tabs, storage, messaging)
│   ├── popup/             # Tool picker UI (or side panel)
│   ├── sidepanel/         # Optional: full tool UI in side panel
│   ├── content/           # Content scripts (one per tool or one loader)
│   ├── tools/             # One module per tool (e.g. css-inspector, api-tester)
│   └── shared/            # Types, constants, messaging, storage
└── public/                # Icons, static assets
```

- **Popup/side panel:** Lists tools; clicking a tool either runs it in the current tab (content script) or opens a panel (e.g. API Tester, Cookie Editor).
- **Content scripts:** Injected when a tool is activated (or on demand). Communicate with background via `chrome.runtime.sendMessage` / `chrome.tabs.sendMessage`.
- **Storage:** `chrome.storage.local` (or `sync`) for user preferences, saved requests (API Tester), todo list, etc.

### Phased rollout

**Phase 1 – Shell + 3–5 core tools**

- Extension shell: manifest, popup (or side panel) with navigation, background script.
- First tools (pick 3–5): e.g. **CSS Inspector**, **Page Outliner**, **Color Picker**, **Live Text Editor**, **Take Screenshot**.
- Goal: installable, usable on any tab, with the same “pick a tool” mental model as SuperDev.

**Phase 2 – Layout & content tools**

- Move Element, Delete Element, Export Element, Reader Mode, List All Fonts, Fonts Changer.

**Phase 3 – Data & dev tools**

- API Tester, Cookie Editor, Table Capture, Site Stack, Redirect Path, SEO Meta Inspector, Meta Tags Preview.

**Phase 4 – Media, measurement, utility**

- Extract Images, Image Replacer, Page Ruler, Responsive Viewer, Open Multiple URLs, Todo Tasks, Email Finder, Clear Browsing Data, Save as PDF.

**Phase 5 – Advanced**

- Accessibility Tools, Page Speed Insights, Web Scraper, Currency Converter, Stripe Analytics (optional; may require backend or external API).

### Permissions (to refine from manifest)

- `activeTab`, `scripting`, `storage` (baseline).
- Optional by tool: `downloads`, `cookies`, `webRequest` or `declarativeNetRequest`, `sidePanel`, `tabs`, host permissions for API Tester / Redirect Path, etc.

### What to copy vs avoid

- **Copy:** Feature set (list of tools and short descriptions), rough categories, “one extension, many tools” UX.
- **Avoid:** Copying their exact code or assets; reimplement from spec and inspection only. Use your own naming, structure, and dependencies.

---

## Next Steps

1. **Inspect in Edge:** Open SuperDev Pro in Edge, capture popup/side panel UI and (if possible) manifest/structure (see “How to Inspect the Real Extension” above).
2. **Create spec:** Add `specs/002-superdev-clone/spec.md` with UX flows (e.g. “user clicks tool X → content script does Y”) and acceptance criteria per tool.
3. **Scaffold extension:** Repo folder (e.g. `apps/extension` or `extensions/superdev-clone`), MV3 manifest, popup + background + one content script “hello” tool.
4. **Implement Phase 1:** Build shell + first 3–5 tools; test in Chrome and Edge.
5. **Iterate:** Add tools in phases 2–5, and refine from your own Edge inspection and usage.

---

## References

- [SuperDev Pro – Web Tools](https://superdevpro.com/web-tools)
- [SuperDev Pro – Docs](https://superdevpro.com/docs)
- [Chrome Web Store – SuperDev Pro](https://chromewebstore.google.com/detail/superdev-pro/jlkikimlceonbmfjieipbonnglnlchhl)
- [Chrome Extension MV3](https://developer.chrome.com/docs/extensions/mv3/)
- [Edge Extension docs](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/)
