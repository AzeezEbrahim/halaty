<div align="center">

# Halaty

**Open source, self-hosted personal health records for you and your family.**

Keep lab results, medical documents, scans and medications in one place. Let AI read them. Share them with any doctor using one link.

[**halaty.org**](https://halaty.org) · [Quick start](#quick-start) · [Features](#features) · [Contributing](CONTRIBUTING.md)

[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Stars](https://img.shields.io/github/stars/AzeezEbrahim/halaty?style=flat)](https://github.com/AzeezEbrahim/halaty/stargazers)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/health-insights-dark.webp">
  <img src="docs/screenshots/health-insights-light.webp" alt="Halaty health dashboard with lab results and a Hemoglobin A1c trend chart" width="900">
</picture>

</div>

## Why Halaty

Your medical history is scattered across paper reports, PDFs, hospital portals and CDs. Every new doctor asks for it again. Halaty (Arabic: حالتي, "my condition") keeps it together, on a server you control.

## Features

- **Medical document storage:** PDFs, photos and scanned reports, with search.
- **AI lab results extraction:** OCR reads a report and pulls out the lab values, medications, vital signs and diagnoses.
- **Health trends:** charts for every lab test and vital sign, with the normal range marked.
- **Medication tracker:** doses, schedules and who prescribed them.
- **Medical imaging:** upload DICOM studies (MRI, CT, X-ray) and open them in the browser.
- **Family health records:** a separate profile for each family member.
- **Share with a doctor:** one link, with an optional password and expiry date.
- **AI health assistant:** ask questions about your own records.
- **Voice notes and video consultations.**
- **English and Arabic**, with full right-to-left support. Light and dark mode.

| Dashboard | What a doctor sees |
| --- | --- |
| ![Personal health record dashboard](docs/screenshots/dashboard.webp) | ![Medical case shared with a doctor](docs/screenshots/shared-case.webp) |
| **Medications** | **Arabic** |
| ![Medication tracker](docs/screenshots/medications.webp) | ![Halaty in Arabic with right-to-left layout](docs/screenshots/arabic.webp) |

## Quick start

You need [Docker](https://docs.docker.com/get-docker/), [Node.js 22+](https://nodejs.org) and [pnpm](https://pnpm.io/installation). On Windows, use [WSL2](https://learn.microsoft.com/windows/wsl/install).

```bash
git clone https://github.com/AzeezEbrahim/halaty.git
cd halaty
pnpm install
pnpm quickstart
pnpm dev
```

Open **http://127.0.0.1:3000** and sign in with the demo account:

```
demo@halaty.org
HalatyDemo2027
```

`pnpm quickstart` starts the database, writes the settings files and adds sample data. The first run downloads a few GB. It is safe to run again.

You can also create your own account. Emails aren't really sent on your computer: read the sign-up code at http://127.0.0.1:54324.

### Turn on the AI chat

Get a free [Gemini API key](https://aistudio.google.com/apikey), then:

```bash
pnpm quickstart --gemini-key=YOUR_KEY
```

### Turn on document reading

This adds the service that reads uploaded reports. It also needs [uv](https://docs.astral.sh/uv/getting-started/installation/), and works without a GPU.

```bash
pnpm quickstart --ai --gemini-key=YOUR_KEY
```

Then start these in two more terminals, from `services/ai-v3`:

```bash
.venv/bin/python -m uvicorn app.main:app --port 8000
.venv/bin/python -m app.worker
```

On Docker Desktop, first turn on **Settings > Resources > Network > Enable host networking**.

### Turn on the DICOM viewer

Needs [Yarn](https://yarnpkg.com) and about 10 minutes:

```bash
bash apps/viewer/build.sh
```

### Something not working?

| Problem | Fix |
| --- | --- |
| `Docker is not running` | Start Docker Desktop, then run `pnpm quickstart` again. |
| A port is already in use | Stop your other Supabase project: `npx supabase stop --project-id NAME` |
| Chat says you need a paid plan | New accounts start on the free plan. Run `./scripts/dev-upgrade-subscription.sh you@example.com` (needs `psql`). |
| Start over (**deletes all local data**) | `npx supabase stop --no-backup`, then `pnpm quickstart` |

## Your data and privacy

- Your records stay in your own database and file storage.
- **With AI turned on, the text and images of your documents are sent to Google Gemini.** With AI off, they are not.
- Analytics and error tracking are off unless you add your own keys.
- Two small outside calls remain: default avatars load from dicebear.com, which receives an ID, name or email, and opening a shared link looks up the visitor's city with ip-api.com.
- Every table uses row-level security, so users can only read their own records.

The demo settings are for your own computer. Before putting Halaty on the internet, follow the [deployment guide](docs/DEPLOY.md) and use your own secrets. There is also a guide for [free hosting on Vercel and Supabase](docs/DEPLOY_VERCEL_FREE.md).

> Halaty is not a medical device and does not give medical advice. AI can misread documents, so check values against the original report.

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS, Supabase (PostgreSQL), FastAPI, PaddleOCR, LiteLLM, Gemini, OHIF Viewer and LiveKit.

```
apps/web/           Web app (Next.js)
apps/viewer/        DICOM viewer (OHIF)
services/ai-v3/     Document reading and AI (Python)
services/infra/     LiteLLM, Redis, Prefect, Ollama, LiveKit
supabase/           Database schema
packages/           Shared UI, types and Supabase clients
```

More detail: [database](supabase/README.md), [AI pipeline](services/ai-v3/README.md), [AI infrastructure](services/infra/README.md).

## Contributing

Bug reports, translations and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately, as described in [SECURITY.md](SECURITY.md).

If Halaty is useful to you, a star helps other people find it.

## License

[AGPL-3.0](LICENSE). You can use, change and self-host Halaty for free. If you run a changed version for other people, you must share your source code with them under the same license.

Lab test codes come from LOINC. See [NOTICE](NOTICE).
