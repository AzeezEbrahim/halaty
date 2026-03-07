## Halaty — Personal Medical Records, Unified

**Halaty** (حالتي — *“My Condition”*) is a SaaS platform that enables individuals to **collect, organize, and securely share their medical data in one place**, regardless of hospital, country, or healthcare system.

### The Problem

Today, when patients move between hospitals, doctors, or even countries, they are asked to bring their medical history with them. In practice, this data is scattered across:

- Paper reports
- PDFs and images sent by email
- CDs containing medical imaging (DICOM)
- Printed lab results
- Informal notes or explanations from the patient

This makes continuity of care slow, error-prone, and inconvenient. Shipping CDs, forwarding emails, or carrying physical documents is not a scalable or reliable solution.

### The Solution

Halaty allows users to **digitize their entire medical history** and access it anytime, anywhere.

Users upload their medical data once, then:

- Organize it into structured records
- Create curated **case studies**
- Share those case studies securely with any doctor using a single link

Instead of sending files, CDs, or emails, the patient simply shares a link.

---

## Core Data Types

Halaty supports multiple types of medical data:

- **Documents**
    
    PDFs, images, Word files, or any documents received from doctors or hospitals.
    
- **Medical Imaging**
    
    DICOM files (CT, MRI, X-ray, etc.).
    
- **Medication**
    
    Current and historical medications the patient is taking.
    
- **Voice Notes**
    
    Audio recordings where users explain symptoms, timelines, or concerns in their own words.
    

---

## Case Studies

Users can create a **Case Study** by selecting specific records from their data:

- Relevant documents
- Imaging
- Medications
- Voice notes (transcribed)

This produces a **clean, readable medical summary** designed for doctors.

The final step is the **Share Page**, where users generate a secure share link and control access.

---

## Sharing & Access Control

- Share via a private link (read-only)
- Control what is included
- Revoke access at any time
- Share across borders instantly (no physical media, no email chains)

---

## AI Capabilities

Halaty is not just storage — it is an **intelligent health data system**.

### 1. OCR & Medical Data Extraction Pipeline

Hosted on Fly.io.

- Uses **GLM-OCR** for document understanding
- Extracts:
    - Medications → auto-suggested in the Medication section
    - Lab results → structured into standardized health metrics
- Builds structured datasets from unstructured medical documents
- Supports visualization (charts, trends, timelines)
- Every extracted data point is traceable back to its source via:
    - Bounding boxes
    - Source document references
- Includes a **reasoning model** in the OCR pipeline to:
    - Normalize inconsistent formats
    - Infer missing structure
    - Detect new or uncommon lab values

### 2. Voice Transcription

Hosted on Fly.io.

- Uses **Qwen-3** for speech-to-text
- Transcribes patient voice notes into searchable medical context

### 3. Talk to Your Health Data

A dedicated **Health AI Assistant** that can:

- Read uploaded documents
- Understand extracted lab results
- Review medications
- Listen to (and reason over) transcribed voice notes

## Family Profiles

- Users can create **separate profiles for family members,** color coded theme page
- Each profile has isolated data and permissions,
- Ideal for parents, children, or dependents

## Upload Experience

- Web-based upload today
- record directly voice notes

Future support for:

1- external link: Camera-based scanning QR to open camera to take picture and scan (no printer or scanner required) or upload 

2- Mobile app 

## subscription plans:

monthly and yearly
free | basic | family