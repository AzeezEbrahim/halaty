const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://halaty.org";

export function GET() {
  const body = `# Halaty

> Halaty is a personal health records platform. Users store medical documents, imaging studies (DICOM), lab results, medications, voice notes, and vital signs in one secure place. AI extracts structured data from uploads, family profiles let one account manage records for relatives, and case studies can be shared with doctors via signed links.

Halaty is bilingual (English and Arabic) and built for patients in Saudi Arabia and the broader region. Each public page is available in both languages — replace \`/en\` with \`/ar\` in any URL below for the Arabic version.

## Public pages (English)

- [Home](${baseUrl}/en): Product overview, features, and product tour
- [Pricing](${baseUrl}/en/pricing): Free, Basic, and Family plan tiers
- [Contact](${baseUrl}/en/contact): Contact form and support email
- [Privacy Policy](${baseUrl}/en/privacy): How user health data is handled
- [Terms of Service](${baseUrl}/en/terms): Terms governing use of the service

## Public pages (Arabic)

- [الرئيسية](${baseUrl}/ar): نظرة عامة على المنتج والميزات وجولة المنتج
- [الأسعار](${baseUrl}/ar/pricing): الخطط المجانية والأساسية والعائلية
- [تواصل معنا](${baseUrl}/ar/contact): نموذج التواصل وبريد الدعم
- [سياسة الخصوصية](${baseUrl}/ar/privacy): كيف يتم التعامل مع بيانات المستخدمين الصحية
- [الشروط والأحكام](${baseUrl}/ar/terms): الشروط التي تحكم استخدام الخدمة

## What Halaty does

- Stores medical documents (PDFs, images, lab reports) with AI-powered extraction
- Imaging viewer for DICOM studies (X-ray, CT, MRI, ultrasound, echo)
- Medication tracker with dosage, frequency, and history
- Vital signs and lab results with reference-range tracking
- Voice notes with AI transcription
- Family profiles (one subscription, multiple family members)
- AI chat assistant grounded in the user's own medical records
- Shareable case studies for sending records to doctors worldwide

## What Halaty is not

- Not a telemedicine service. No physician consultations are provided.
- Not a substitute for medical advice, diagnosis, or treatment.
- Not insurance, billing, or claims software.

## Contact

- Support: support@halaty.org
- Website: ${baseUrl}
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
