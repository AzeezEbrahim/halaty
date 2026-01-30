# SuperDev Pro – Inspection Checklist (Edge)

Use this when you open **SuperDev Pro** in Edge to capture everything needed for the clone.

## 1. Extension entry points

- [ ] Open `edge://extensions`, find SuperDev Pro, note **Extension ID**
- [ ] Click the extension icon: is the UI a **popup** or **side panel**?
- [ ] Is there an **options** page? (Right-click icon or extension details)
- [ ] Screenshot: **main tool list** (all tools visible at once or grouped?)

## 2. UI structure

- [ ] How are the 30 tools presented? (grid, list, categories, search?)
- [ ] Icons: same style for all or per category?
- [ ] Any keyboard shortcuts shown in the UI? (see also docs: Extension Shortcuts)
- [ ] Screenshots: popup/side panel, one tool “open” (e.g. CSS Inspector or API Tester)

## 3. DevTools on the extension

- [ ] Right-click inside **popup** → Inspect → DevTools opens
- [ ] In **Elements**: note main layout (e.g. sidebar + content, single column)
- [ ] In **Application**: Storage (local/sync?), cookies
- [ ] In **Sources**: script names (background, content, popup) if readable

## 4. One tool in depth (e.g. CSS Inspector)

- [ ] Open a normal webpage (e.g. superdevpro.com)
- [ ] Activate **CSS Inspector** from the extension
- [ ] Where does the UI appear? (sidebar, overlay, floating panel, inline?)
- [ ] How do you select an element? (click on page, hover highlight?)
- [ ] Where are styles shown? (panel list, inline editor?)
- [ ] Screenshot: full flow (tool on + element selected + styles visible)

## 5. Optional: unpacked extension

- [ ] If you have the unpacked folder: copy `manifest.json` and list top-level files
- [ ] Note: `background` (service worker?), `content_scripts`, `permissions`, `side_panel`

## 6. Docs

- [ ] [Extension Shortcuts](https://superdevpro.com/docs/extension-shortcuts) – list all shortcuts
- [ ] [Install / Activate](https://superdevpro.com/docs/install-extension) – any special setup (e.g. license) we can skip for the clone

---

After inspection, add:

- Screenshots into `specs/002-superdev-clone/screenshots/` (create folder if needed)
- Short notes in `specs/002-superdev-clone/plan.md` under “Inspection notes” or in this file
