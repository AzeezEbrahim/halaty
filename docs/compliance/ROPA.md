# سجل أنشطة معالجة البيانات الشخصية — Record of Processing Activities (RoPA)

> **النظام المرجعي:** نظام حماية البيانات الشخصية (م/19) ولائحته التنفيذية — المادة (31) من النظام والمادة (33) من اللائحة التنفيذية.
> **المنشأ من:** الدليل الاسترشادي لسجلات أنشطة معالجة البيانات الشخصية (سدايا، أغسطس 2024).
>
> **Status:** Internal record. Must be kept written, accurate, current, and made available to SDAIA on request. Retain during processing **+ 5 years** after the processing activity ends.
>
> ⚠️ **TO FINALISE — fill the placeholders below and have a PDPL lawyer review before relying on this:**
> - `[CONTROLLER_LEGAL_NAME]` — your full legal name (individual controller).
> - `[DPO_CONTACT]` — DPO email/phone (you, as self-appointed DPO).
> - Retention period after account deletion is set to a **default of 90 days** — confirm or change.

---

## 1. جهة التحكم (Controller)

| الحقل / Field | القيمة / Value |
|---|---|
| الاسم / Name | `[CONTROLLER_LEGAL_NAME]` — natural person (individual controller) |
| النشاط / Activity | منصة سجلات صحية شخصية — personal health-records SaaS (halaty.org) |
| الموقع / Service | https://halaty.org |
| بيانات التواصل / Contact | support@halaty.org |
| السجل الوطني / National Register | مسجّل كـ "فرد" في منصة حوكمة البيانات الوطنية — registered as Individual *(complete after registration; add certificate no.)* |

## 2. مسؤول حماية البيانات الشخصية (DPO)

| الحقل / Field | القيمة / Value |
|---|---|
| الاسم / Name | `[CONTROLLER_LEGAL_NAME]` (self-appointed — مُعيّن ذاتيًا) |
| بيانات التواصل / Contact | `[DPO_CONTACT]` |
| الأساس / Basis | يُعيّن لأن النشاط الأساسي يقوم على معالجة بيانات حساسة (قواعد تعيين مسؤول حماية البيانات، المادة 5) |

## 3. أغراض المعالجة (Purposes of processing)

- إنشاء الحسابات وإدارتها والمصادقة وأمان الحساب (incl. 2FA).
- تخزين السجلات الصحية وتنظيمها وعرضها والبحث فيها وتصديرها ومشاركتها بتوجيه المستخدم.
- معالجة المستندات والملاحظات الصوتية بالذكاء الاصطناعي (استخراج، تحليل، تفريغ صوتي، دردشة) — *عند طلب المستخدم*.
- الاستشارة عبر غرفة الفيديو (WebRTC) — *أداة اتصال محايدة؛ المستخدم يدعو من يشاء*.
- الفوترة والاشتراكات ومنع إساءة الاستخدام وفرض حدود الخطط.
- الدعم وحل المشكلات والامتثال للالتزامات النظامية.

## 4. فئات البيانات الشخصية وفئات أصحابها (Data categories & subjects)

**فئات أصحاب البيانات / Data-subject categories:** أصحاب الحسابات (users); أفراد العائلة/المُعالون عبر الملفات العائلية (family profiles, incl. minors via guardian); مستلمو روابط المشاركة (doctors/family — limited view only).

| الفئة / Category | أمثلة / Examples | حساسة؟ / Sensitive? |
|---|---|---|
| الحساب والهوية / Account & identity | name, email, phone, auth identifiers, security settings | No |
| الملف الصحي / Health profile | DOB, medications, lab results, diagnoses, vitals, imaging (DICOM) metadata, family-profile details | **نعم / Yes (sensitive)** |
| الملفات والوسائط / Files & media | PDFs, images, DICOM files, thumbnails, voice notes + transcripts | **نعم / Yes (sensitive)** |
| المشاركة والوصول / Sharing & access | share links/tokens, expiry, password-protection status, access logs (IP, user-agent, approx. geo) | No (logs may be personal) |
| الفوترة / Billing | plan, interval, subscription status, Whop identifiers | No |
| الدعم / Support | messages via contact/support channels | No |
| التقنية والاستخدام / Technical & usage | device/browser, session & auth events, language preference, product analytics | No |

## 5. مدد الاحتفاظ (Retention)

- بيانات الحساب والسجلات الصحية: طوال مدة الحساب، ثم تُحذف خلال **[90 يومًا — default, confirm]** بعد حذف الحساب (لإتاحة الاستعادة من النسخ الاحتياطية).
- سجلات الدخول/الأمان والفواتير وآثار التدقيق: تُحفظ لمدة إضافية معقولة عند الحاجة للأمان/الفوترة/الامتثال، ثم تُحذف أو يُخفى تعريفها.
- النسخ الاحتياطية تُدوّر ضمن دورة الاحتفاظ القياسية.

## 6. جهات الإفصاح ومعالجو البيانات (Recipients / sub-processors)

| المعالِج / Sub-processor | الغرض / Purpose | الموقع / Location | خارج المملكة؟ |
|---|---|---|---|
| Supabase | Auth, Postgres DB, Storage | US/EU | **نعم / Yes** |
| Hetzner | Compute/app hosting | Germany (EU) | **نعم / Yes** |
| Google (Gemini) | AI: extraction, chat, embeddings, voice | US / global | **نعم / Yes** |
| Modal | PaddleOCR GPU (OCR_BACKEND=modal) | US | **نعم / Yes** |
| Whop | Subscriptions / billing | US | **نعم / Yes** |
| Resend | Transactional email (2FA) | US | **نعم / Yes** |
| PostHog | Product analytics | US/EU | **نعم / Yes** |
| Sentry | Error monitoring | US | **نعم / Yes** |
| LiveKit | Video consultation rooms (WebRTC) | US / cloud | **نعم / Yes** |

> Plus: people the user explicitly shares records with (doctors, family) via a valid link/password — user-directed disclosure, read-only.

## 7. نقل البيانات خارج المملكة (Cross-border transfer)

- **يتم النقل؟** نعم — جميع المعالِجين في القسم (6) خارج المملكة. الاستضافة والمعالجة بالذكاء الاصطناعي تتمان خارج المملكة.
- **الأساس النظامي / Legal basis:** الموافقة الصريحة لصاحب البيانات + ضمانات مناسبة (Standard Contractual Clauses / provider DPAs).
- **الحالة / Status:** ⚠️ يلزم استكمال **تقويم مخاطر النقل (Transfer Risk Assessment)** وتوثيق آلية الضمانات لكل معالِج (Model 2: جهة تحكم → جهة معالجة). **بند مفتوح — يُنجز مع المحامي.**
- البيانات الحساسة تتطلب تدابير حماية إضافية عند النقل.

## 8. التدابير الأمنية (Security measures)

- التشفير أثناء النقل (TLS) وفي التخزين (Supabase at-rest).
- صلاحيات على مستوى الصف (RLS) محصورة بالمالك عبر `auth_owns_profile()` — لكل جداول السجلات الصحية.
- المصادقة الثنائية (2FA) عبر البريد — مُفعَّلة بحاجز على جانب الخادم (`two_factor_pending` DB flag).
- روابط المشاركة بتوكن عشوائي 192-bit (CSPRNG) + خيار كلمة مرور (bcrypt) + انتهاء صلاحية + سجل وصول.
- عزل مفتاح service-role عن العميل؛ التحقق من توقيع webhook (Whop).
- مراجعة دورية للتدابير وتحديثها حسب الحاجة.

---
*آخر تحديث / Last updated: 2026-05-23. يُراجع عند أي تغيير في الأنشطة أو المعالِجين أو الأغراض.*
