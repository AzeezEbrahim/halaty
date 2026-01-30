# Halaty (حالتي) - 

Halaty is a personal and family health-records hub. Users upload medical documents (PDF/JPG/PNG) and imaging studies (DICOM). Halaty organizes them by profile (owner and family members), enables health data entry, provides powerful search across records, and allows users to create and securely share curated case studies with doctors.

# Public Pages (Unauthenticated) 
- Landing page: Simple marketing page explaining the value proposition. 
- Contact Us: Email-based contact only.

## UX/UI Guide && User stories in frontend:
"
design of landing page is deffered to last thing
"
## Related and will be used api endpoints, and tables:
"

"

# Pages (authenticated) 

## Navbar

Logo
Global Search 
-Searches record titles 
-User notes 
-Extracted document text (when available) 
Language toggle (Arabic RTL / English LTR) 
Notifications ( quick pop up shows latest sonner actions) 
Profile switcher (owner + family members)  
Theme toggle (Dark default / Light)

## UX/UI Guide && User stories in frontend:
"
- search should be in the center and wide
- profile member switcher group avatars and color-coded when switch with color coded badge in navbar


"
## Related and will be used api endpoints, and tables:
"
"


## Dashboard

Quick actions AREA: Upload Record, Create Case Study, Share with Doctor
Recent case studies table/list AREA

## UX/UI Guide && User stories in frontend:
"
keep it simple
i will get back to this once i am ready
"

## Related and will be used api endpoints, and tables:
"

"

## Sidebar

Dashboard
My Records
Case Studies
Shares
Medications
Family

Bottom of sidebar:

Profile info (shows "Owner" or "Member name")
Dropdown: Sign out, Settings, Subscriptions, Profile settings

## UX/UI Guide && User stories in frontend:
"

"
## Related and will be used api endpoints, and tables:
"

"

## My Records

Upload Two upload actions for records: Documents/Reports (PDF/JPG/PNG) one by one each file is a record Imaging (DICOM files or folder) bulk folder scan or file DICOM, and then each imaging is a record Drag & drop supported Document required fields: Title, Date Optional fields: Hospital, Doctor (AI can suggest if omitted) Imaging upload scans DICOM and shows summary: Study Date, Modality, Body Part, Series/Images count Browse two list of records one for documents and one for imaging with filters (date, name, imaging labels filters, etc) Each record supports: quick preview, download Record detail Viewer (PDF/image/DICOM) AI summary Extracted labs (when present) shown in a table and charts Extracted values feed the Dashboard charts and vitals


## UX/UI Guide && User stories in frontend:
"
For DICOM:

Metadata: patient ID, study date, modality, body part, series/image count
Thumbnails

"
## Related and will be used api endpoints, and tables:
"

"

## Case Studies Page
Create a case study by selecting multiple records (documents + imaging) Case study is shareable with doctors via secure link/QR User can add in the case study description, or any record (doc and imaging) and any vitals lab results extracted. can share the record with certain expiration days or never, allow public access


## UX/UI Guide && User stories in frontend:
"

"
## Related and will be used api endpoints, and tables:
"

"

## External view for shared studies (unauthenticated)
 this page is public and should always include: - patiant information from the owner/member as user entered - case study report/docs, and imaging view, play etc and download - any extracted vitals from these specific records, or charts

## UX/UI Guide && User stories in frontend:
"

"
## Related and will be used api endpoints, and tables:
"

"

## Shares
List of shared case studies with: expiration date actions: edit(go to case study and edit study add or remove records/imaging), delete, activate/deactivate Share methods: short link, QR code, email

## UX/UI Guide && User stories in frontend:
"

"
## Related and will be used api endpoints, and tables:
"

"


## Medications Page
For each medication:

Photo of medicine (uploaded)
Name (AI-extracted suggested or manual)
Dosage & frequency (user enters)
Start date
Profile assignment (which family member)
## UX/UI Guide && User stories in frontend:
"

"
## Related and will be used api endpoints, and tables:
"

"


## Family 
Owner can create family member profiles with: photo, first+last name, relationship DOB, gender, height, weight key medical info, alergic Owner can switch active profile from navbar or Family page Family list shows each member with quick stats: records, case studies

## UX/UI Guide && User stories in frontend:
"
there are fallback/avatar to choose if user dont want to upload photo
"
## Related and will be used api endpoints, and tables:
"

"

## Settings page contains: 

### Profile Settings
 (Owner only) Owner profile demographics + medical information “Important information for healthcare providers” section 

### Subscription
 Shows current plan, storage usage, and AI credits usage Plans: Free / Basic / Family / custom (just contact us)

the following is in the plan cards " 
- Free 1 profile Upload: 10 records (docs/imaging) 
100MB storage 
1 case study (2 records) 
30 AI credits/month 
1 share for 24 hours 
- Basic (price: 49 SAR) 
1 profile 
100 records (within storage) 
10GB storage 
300 AI credits/month 
10 case studies Share
 via link/QR + custom expiry 
 - Family (price: 99 SAR) 
 all basic features 
 1 owner + up to 5 members 
 50GB storage 
 1,500 AI credits/month (shared pool) 
 Multi-profile dashboards (color-coded) 
 Extended share expiration 
 " Note: pricing and credits depends on AI and how much it cost me and based on calculation in records and ai summary , storages, hosting , so this might change before shipping the SaaS
so dont focus on implementing credits and whats in the plan unless if its easy and just add these in the cards"


### Security
 update your email update your password/reset password phone number authentication section (link google, or microsfot, apple) enable 2FA via email, delete account


## admin page ( control page):
this is for me, to control entitlements, monitization, and subscription plans and users instead of doing it with sql, or configuration files. also the analytics, google analytics/posthog/vercel. idk maybe using retool?

---

Guardrails
Always show: "Not medical advice. Verify with your clinician."
All AI fields editable
Source highlighting (click value → see where in document)
AI outputs stored separately from originals



E2E Test Criteria
TestWhat it validatesSignup → Create family member → Switch profileProfile isolationUpload PDF → Processing → Summary + Labs appear → Dashboard updatesFull ingestion pipelineUpload DICOM folder → Metadata extracted → Viewer worksImaging flowCreate case study → Attach records → Share link → Open in incognito → Revoke → Link failsShare lifecycleExceed free plan limits → Upload blockedCredit enforcementRTL ↔ English toggle on all pagesLocalizationSigned URLs expire, direct links blocked without authSecurity
DONT SKIPP AUTHINTECATED TEST, SIGNUP AND USE IT TO SIGNIN AND TEST AUTHINTICATED TEST PAGES AND FEATURES

rule of thumbs:
- dont be lazy and if there are any service you need from me to get its api just put it in .env.example and i will put it in .env.local etc
- use skills ( especially for frontend ui/ux use frontend-design skill)
- always test and validate
- always use shadncui comononets/ blocks dont reinvent the wheel and start from scratch css!!!
pnpm dlx shadcn@latest create --preset "https://ui.shadcn.com/init?base=radix&style=nova&baseColor=stone&theme=indigo&iconLibrary=lucide&font=nunito-sans&menuAccent=subtle&menuColor=default&radius=medium&template=next" --template next

https://ui.shadcn.com/create?base=radix&style=nova&baseColor=stone&theme=indigo&iconLibrary=lucide&font=nunito-sans&menuAccent=subtle&menuColor=default&radius=medium&item=chart-example


#Tech Stack (musts) Next.js + Tailwind + shadcn/ui 
turborepo 
Supabase (Auth, DB, Storage) 
backend (supabase not query, but using supabase api) 
hosting: 
Frontend: Vercel 
Backend + workers: Railway 
RTL/LTR Next.js i18n + CSS logical properties 
Job Queue: pgboss 
Admin Tools: Retool Auth
Provider: Supabase Auth 
User Model: Internal users table 
payments: polar.sh

make phase: phase 0: foundation, UI base foundation. phase 1: database design + supabase overlay for full functionality phase 2: backend focus only. phase 3: frontend only in each phase tests test test later on, after MVP and shipping the saas i will switch to Saudi cloud so: The Core Principle (This Decides Everything) Auth providers must be treated as identity issuers, not as your user system. If you follow that rule, switching later is mechanical, not architectural. People often let Supabase be the user model (mistake) The Correct Way to Use Supabase Auth (Safe Path) 1. Always create your own users table Supabase user ≠ Halaty user. Example: auth.users.id -> external_auth_id public.users.id -> internal_user_id Your app never depends on auth.users directly. 2. Treat JWTs as “proof of identity”, nothing else Your backend: Verifies JWT signature Extracts sub (external user ID) Maps it to your internal user No business logic in Supabase policies. 3. Move authorization logic into your API Do NOT Encode business rules in Supabase RLS beyond basic isolation DO Enforce profile ownership Family access Case study sharing Credit limits inside your Railway backend. This makes Supabase swappable.

PRD 1: skills anything related to database and foundation and best practises
PRD 2: anything related to backend
PRD 3: anything related to frontend