<p align="center">
  <a href="https://halaty.org">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/images/banner-dark.webp">
      <img src="docs/images/banner-light.webp" alt="Halaty: all your medical records in one place" width="100%">
    </picture>
  </a>
</p>

<h1 align="center">Halaty: open source, self-hosted medical records for your family</h1>

<p align="center">Let AI read your lab results, see how they change, and share them with any doctor.</p>

<p align="center">
  <a href="https://halaty.org">Website</a> ·
  <a href="https://halaty.org/demo">Live demo</a> ·
  <a href="#get-started">Get started</a> ·
  <a href="#what-you-can-do">Features</a> ·
  <a href="#your-data-stays-yours">Privacy</a> ·
  <a href="#questions">Questions</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-0f8f80" alt="License: AGPL-3.0"></a>
  <a href="https://github.com/AzeezEbrahim/halaty/stargazers"><img src="https://img.shields.io/github/stars/AzeezEbrahim/halaty?color=0f8f80" alt="GitHub stars"></a>
  <a href="https://buymeacoffee.com/azeez289"><img src="https://img.shields.io/badge/buy%20me%20a%20coffee-FFDD00?logo=buymeacoffee&logoColor=black" alt="Buy me a coffee"></a>
</p>

<h3 align="center"><a href="https://halaty.org/demo">Try the live demo →</a></h3>
<p align="center">No account needed. You can also see <a href="https://halaty.org/share/layla-demo">what a doctor sees</a>.</p>

<p align="center">
  <a href="https://halaty.org/demo">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/images/motion/demo-dark.webp">
      <img src="docs/images/motion/demo-light.webp" alt="A tour of Halaty: opening health insights, switching between lab charts, medications, asking the AI assistant, and the page a doctor sees" width="100%">
    </picture>
  </a>
</p>

<br>

# Why Halaty

Your medical history is spread across paper, PDFs, hospital portals and CDs, and every new doctor asks for it again.

Halaty keeps it together. It is a personal health record (PHR) app that you run yourself. It reads your documents with AI, shows how your health changes, and lets you share it with a doctor in one link. The name is Arabic (حالتي) for "my condition".

<p dir="rtl"><b>حالتي</b> تطبيق مفتوح المصدر لحفظ السجلات الطبية لك ولعائلتك على جهازك أو خادمك. يقرأ نتائج التحاليل بالذكاء الاصطناعي، ويعرض تغيّرها مع الوقت، وتشاركها مع أي طبيب برابط واحد. يدعم العربية بالكامل.</p>

<br>

# Get started

```bash
git clone https://github.com/AzeezEbrahim/halaty.git
cd halaty
./setup.sh
pnpm dev
```

Open **http://127.0.0.1:3000** and sign in with the demo account, which is full of sample data:

| Email | Password |
| --- | --- |
| `demo@halaty.org` | `HalatyDemo2027` |

`setup.sh` first checks your computer and tells you if anything is missing. The first run downloads a few GB.

### What you need first

[Docker](https://docs.docker.com/get-docker/), [Node.js 22+](https://nodejs.org) and [pnpm](https://pnpm.io/installation). Pick your system for the exact steps. Halaty is tested on Linux, so if a Mac or Windows step fails, please [tell us](https://github.com/AzeezEbrahim/halaty/issues).

<details>
<summary><b>Mac</b></summary>

With [Homebrew](https://brew.sh):

```bash
brew install --cask docker-desktop
brew install node pnpm
```

Open Docker Desktop and wait until it is running.

</details>

<details>
<summary><b>Windows</b></summary>

1. In PowerShell, run `wsl --install`, then restart your computer.
2. Install [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/). In **Settings > Resources > WSL integration**, turn on Ubuntu.
3. Open the **Ubuntu** app. Follow the Linux steps below there, but skip the Docker step.

</details>

<details>
<summary><b>Linux</b></summary>

```bash
# Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER

# Node.js and pnpm
sudo apt install -y git curl unzip libatomic1
curl -fsSL https://fnm.vercel.app/install | bash
source ~/.bashrc
fnm install --lts
npm install -g pnpm
```

Log out and back in, so that Docker works without `sudo`. On other distributions, replace `apt`.

</details>

### Turn on AI

AI is off until you add a key. Get a free [Gemini API key](https://aistudio.google.com/apikey), then choose:

| You want | Run | Also needs |
| --- | --- | --- |
| Chat about your records | `./setup.sh --gemini-key=YOUR_KEY` | |
| Chat, and reading uploaded documents | `./setup.sh --ai --gemini-key=YOUR_KEY` | [uv](https://docs.astral.sh/uv/getting-started/installation/) |

Document reading runs as two extra programs. `setup.sh` shows the two commands to start them. No GPU needed.

<details>
<summary><b>More options and fixes</b></summary>

**DICOM viewer for MRI, CT and X-ray:** run `bash apps/viewer/build.sh`. It needs [Yarn](https://yarnpkg.com) and takes about 10 minutes.

**Your own account:** sign up in the app. Emails aren't really sent on your computer, so read your code at http://127.0.0.1:54324.

**"AI chat requires a paid plan":** new accounts start on the free plan. Run `./scripts/dev-upgrade-subscription.sh you@example.com` (needs `psql`).

**A port is already in use:** stop your other Supabase project with `npx supabase stop --project-id NAME`.

**Document reading on Docker Desktop:** first turn on **Settings > Resources > Network > Enable host networking**.

**Start over (deletes all local data):** `npx supabase stop --no-backup`, then `./setup.sh`.

</details>

<br>

# What you can do

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/images/ai-lab-reports-dark.webp">
        <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/ai-lab-reports-light.webp">
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/motion/ai-lab-reports-dark.webp">
        <img src="docs/images/motion/ai-lab-reports-light.webp" alt="Blood test report turned into a table of lab results" width="100%">
      </picture>
      <p>Upload a PDF or a photo. Halaty pulls out the lab values, medications, vital signs and diagnoses.</p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/images/health-trends-dark.webp">
        <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/health-trends-light.webp">
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/motion/health-trends-dark.webp">
        <img src="docs/images/motion/health-trends-light.webp" alt="Hemoglobin A1c trend chart with the normal range" width="100%">
      </picture>
      <p>A chart for every lab test and vital sign, with the normal range marked.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/images/share-with-doctor-dark.webp">
        <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/share-with-doctor-light.webp">
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/motion/share-with-doctor-dark.webp">
        <img src="docs/images/motion/share-with-doctor-light.webp" alt="Patient page a doctor sees after opening a shared link" width="100%">
      </picture>
      <p>One link opens the case you picked, with no account needed. Add a password or an expiry date.</p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/images/family-records-dark.webp">
        <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/family-records-light.webp">
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/motion/family-records-dark.webp">
        <img src="docs/images/motion/family-records-light.webp" alt="Family profiles for a parent, spouse and child" width="100%">
      </picture>
      <p>A separate health record for each person, under one account.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/images/medication-tracker-dark.webp">
        <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/medication-tracker-light.webp">
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/motion/medication-tracker-dark.webp">
        <img src="docs/images/motion/medication-tracker-light.webp" alt="Medication list with doses and schedules" width="100%">
      </picture>
      <p>Doses, schedules, and what each medicine is for.</p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/images/english-arabic-dark.webp">
        <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/english-arabic-light.webp">
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/motion/english-arabic-dark.webp">
        <img src="docs/images/motion/english-arabic-light.webp" alt="Halaty dashboard in English and in Arabic" width="100%">
      </picture>
      <p>Full right-to-left support, in light and dark mode.</p>
    </td>
  </tr>
</table>

Also included: DICOM medical imaging in the browser, an AI assistant that answers questions about your records, voice notes, video consultations, and two-step sign-in by email.

<br>

# Your data stays yours

- Your records live in your own database and file storage.
- **With AI on, your documents are sent to Google Gemini to be read.** With AI off, they are not.
- Analytics and error tracking are off unless you add your own keys.
- Every database table has row-level security, so people can only read their own records.
- Two small outside calls remain: default avatars load from dicebear.com, which receives an ID, name or email, and opening a shared link looks up the visitor's city with ip-api.com.

The demo settings are only for your own computer. To put Halaty on the internet, follow the [deployment guide](docs/DEPLOY.md), or [host it free on Vercel and Supabase](docs/DEPLOY_VERCEL_FREE.md). You can also [put a demo online](docs/DEMO.md), with no database at all.

> [!IMPORTANT]
> Halaty is not a medical device and does not give medical advice. AI can misread a document, so check values against the original report.

<br>

# Questions

**Is Halaty free?**
Yes. All the code is free to use and host. New accounts start with some limits, and on your own server you can [lift them](scripts/dev-upgrade-subscription.sh) with one command.

**Can AI read my blood test results?**
Yes. Upload a PDF or photo of the report, and Halaty turns it into a table with the normal range for each test. It reads the values. It does not diagnose you.

**How do I share my medical records with a new doctor?**
Pick the documents and medications that matter, add a note, and send the link. The doctor opens it in a browser, without an account. You can set a password and an expiry date.

**Can I keep records for my children or parents?**
Yes. Each person gets a separate profile under your account.

**Can it open MRI, CT and X-ray files?**
Yes, if they are DICOM files, the format hospitals put on CDs. It uses the open source OHIF viewer, which you [build once](#get-started).

**Does it import from my hospital or MyChart?**
No. Halaty isn't connected to hospital systems. You download your files there and upload them here.

**Is it HIPAA compliant?**
Halaty has no certification. If you run it for yourself, your records stay under your control. If you run it for patients or customers, meeting the health privacy laws in your country is up to you.

**Is Halaty an alternative to Fasten Health or OpenHealth?**
Yes, if your records are paper, PDFs or scans. Halaty reads those, and adds family profiles, sharing with doctors, and Arabic. If you have FHIR files from a patient portal, use [YourPHR](https://github.com/jwilleke/yourphr), which continues [Fasten](https://github.com/fastenhealth/fasten-onprem) now that it is archived. [OpenHealth](https://github.com/OpenHealthForAll/open-health) focuses on chatting with AI about your health and supports more AI models.

<br>

# Built with

[Next.js](https://nextjs.org), React, TypeScript, Tailwind CSS, [shadcn/ui](https://ui.shadcn.com), [Supabase](https://supabase.com) (PostgreSQL), FastAPI, [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), [LiteLLM](https://github.com/BerriAI/litellm), Gemini, [OHIF Viewer](https://github.com/OHIF/Viewers) and [LiveKit](https://github.com/livekit/livekit). The chat uses [assistant-ui](https://github.com/assistant-ui/assistant-ui) and the [Vercel AI SDK](https://github.com/vercel/ai).

| Folder | What's inside |
| --- | --- |
| `apps/web` | The web app |
| `services/ai-v3` | [Document reading and AI](services/ai-v3/README.md), in Python |
| `services/infra` | [Supporting services for AI](services/infra/README.md) |
| `supabase` | [Database](supabase/README.md) |
| `packages` | Shared interface, types and database clients |

<br>

# Join in

Bug reports, translations and pull requests are welcome. Start with the [contributing guide](CONTRIBUTING.md). Found a security problem? Please [report it privately](SECURITY.md).

**If Halaty is useful to you, give it a star.** It helps other people find it. You can also [buy me a coffee](https://buymeacoffee.com/azeez289).

# Commercial use

You can use Halaty in a business for free under its [license](#license). Write to [support@halaty.org](mailto:support@halaty.org?subject=Commercial%20use%20of%20Halaty) if you want to:

- use it without sharing your own code
- get help setting it up for a clinic or company
- add a feature you need

# License

[AGPL-3.0](LICENSE). Use it, change it and host it for free. If you run a changed version for other people, you must share your code under the same license. Lab test codes come from LOINC, see [NOTICE](NOTICE).
