import { SHOW_PRICING } from "@/lib/constants/site";
export type LocalizedText = {
  en: string;
  ar: string;
};

export type LegalSection = {
  id: string;
  title: LocalizedText;
  paragraphs?: LocalizedText[];
  bullets?: LocalizedText[];
  note?: LocalizedText;
};

export type LegalDocument = {
  slug: "terms" | "privacy";
  badge: LocalizedText;
  title: LocalizedText;
  summary: LocalizedText;
  lastUpdated: LocalizedText;
  highlightLabel: LocalizedText;
  highlights: LocalizedText[];
  relatedLabel: LocalizedText;
  relatedLinks: Array<{
    href: string;
    label: LocalizedText;
    description: LocalizedText;
  }>;
  contactLabel: LocalizedText;
  contactText: LocalizedText;
  sections: LegalSection[];
};

export const SUPPORT_EMAIL = "support@halaty.org";

export const TERMS_DOCUMENT: LegalDocument = {
  slug: "terms",
  badge: {
    en: "Terms & Conditions",
    ar: "الشروط والأحكام",
  },
  title: {
    en: "Terms that match how Halaty actually works",
    ar: "شروط تعكس طريقة عمل حالتي فعلياً",
  },
  summary: {
    en: "These Terms govern access to Halaty's website, apps, storage, sharing, billing, and AI-powered health record features.",
    ar: "تنظم هذه الشروط الوصول إلى موقع حالتي وتطبيقاته وخدمات التخزين والمشاركة والفوترة وميزات السجلات الصحية المدعومة بالذكاء الاصطناعي.",
  },
  lastUpdated: {
    en: "Last updated: May 23, 2026",
    ar: "آخر تحديث: 23 مايو 2026",
  },
  highlightLabel: {
    en: "What these terms cover",
    ar: "ما الذي تغطيه هذه الشروط",
  },
  highlights: [
    {
      en: "Personal health records, medical documents, imaging, medications, voice notes, family profiles, and case-study sharing.",
      ar: "السجلات الصحية الشخصية، المستندات الطبية، الصور الطبية، الأدوية، الملاحظات الصوتية، الملفات العائلية، ومشاركة الملخصات الطبية.",
    },
    {
      en: "AI-assisted extraction and chat features that help organize records but do not replace professional medical judgment.",
      ar: "ميزات الذكاء الاصطناعي للمساعدة في استخراج البيانات والدردشة لتنظيم السجلات، لكنها لا تستبدل الحكم الطبي المهني.",
    },
    {
      en: "Paid subscriptions billed in SAR on a recurring basis until cancelled in account settings or otherwise ended under these Terms.",
      ar: "الاشتراكات المدفوعة التي تُفوتر بالريال السعودي بشكل متكرر إلى أن يتم إلغاؤها من إعدادات الحساب أو إنهاؤها وفق هذه الشروط.",
    },
  ],
  relatedLabel: {
    en: "Related pages",
    ar: "صفحات مرتبطة",
  },
  relatedLinks: [
    {
      href: "/privacy",
      label: {
        en: "Privacy Policy",
        ar: "سياسة الخصوصية",
      },
      description: {
        en: "How Halaty collects, uses, stores, and shares personal and health data.",
        ar: "كيف تجمع حالتي البيانات الشخصية والصحية وتستخدمها وتخزنها وتشاركها.",
      },
    },
    ...(SHOW_PRICING ? [{
      href: "/pricing",
      label: {
        en: "Pricing",
        ar: "الأسعار",
      },
      description: {
        en: "Current plan names, limits, and billing intervals shown in the product.",
        ar: "أسماء الخطط الحالية وحدودها وفترات الفوترة المعروضة داخل المنتج.",
      },
    }] : []),
  ],
  contactLabel: {
    en: "Questions about these Terms?",
    ar: "هل لديك أسئلة حول هذه الشروط؟",
  },
  contactText: {
    en: "support@halaty.org",
    ar: "support@halaty.org",
  },
  sections: [
    {
      id: "acceptance",
      title: {
        en: "1. Acceptance and scope",
        ar: "1. القبول والنطاق",
      },
      paragraphs: [
        {
          en: "These Terms and Conditions apply to your access to and use of Halaty's website, web application, mobile or embedded experiences, and any related services we make available.",
          ar: "تنطبق هذه الشروط والأحكام على وصولك إلى موقع حالتي وتطبيق الويب والتجارب المدمجة أو المحمولة وأي خدمات مرتبطة نوفرها.",
        },
        {
          en: "By creating an account, signing in, uploading records, sharing information, subscribing to a plan, or otherwise using the Services, you agree to these Terms and our Privacy Policy.",
          ar: "بإنشاء حساب أو تسجيل الدخول أو رفع السجلات أو مشاركة المعلومات أو الاشتراك في خطة أو استخدام الخدمات بأي شكل آخر، فإنك توافق على هذه الشروط وعلى سياسة الخصوصية.",
        },
        {
          en: "Halaty is an individual-run service based in the Kingdom of Saudi Arabia. In these Terms, \"Halaty,\" \"we,\" \"us,\" and \"our\" refer to its operator, who makes the Services available to you through the website, application, billing flow, or related notices.",
          ar: "حالتي خدمة يُشغّلها فرد ومقرّها المملكة العربية السعودية. ويُقصد في هذه الشروط بـ \"حالتي\" و\"نحن\" و\"لنا\" و\"خاصتنا\" مُشغّلها، الذي يتيح لك الخدمات من خلال الموقع أو التطبيق أو مسار الفوترة أو الإشعارات المرتبطة بها.",
        },
      ],
    },
    {
      id: "service",
      title: {
        en: "2. What Halaty provides",
        ar: "2. ما الذي تقدمه حالتي",
      },
      paragraphs: [
        {
          en: "Halaty is a personal health records platform. The Services may include document storage, medical imaging management, medications, voice notes, family profiles, case-study creation, secure sharing links, and AI-assisted extraction or chat features.",
          ar: "حالتي منصة للسجلات الصحية الشخصية. وقد تشمل الخدمات تخزين المستندات، وإدارة الصور الطبية، والأدوية، والملاحظات الصوتية، والملفات العائلية، وإنشاء الملخصات الطبية، وروابط المشاركة الآمنة، وميزات الذكاء الاصطناعي للمساعدة في الاستخراج أو الدردشة.",
        },
        {
          en: "Features, limits, storage quotas, AI credits, and billing flows may change over time. We may add, modify, suspend, or discontinue parts of the Services.",
          ar: "قد تتغير الميزات والحدود وحصص التخزين وأرصدة الذكاء الاصطناعي وآليات الفوترة مع مرور الوقت. ويجوز لنا إضافة أجزاء من الخدمات أو تعديلها أو تعليقها أو إيقافها.",
        },
        {
          en: "Some features may be experimental, beta, or pre-release. Unless Halaty expressly agrees otherwise in writing, the Services are not offered with custom enterprise, medical-device, archival, or regulated-hosting commitments.",
          ar: "قد تكون بعض الميزات تجريبية أو في مرحلة بيتا أو ما قبل الإطلاق. وما لم توافق حالتي صراحةً على خلاف ذلك كتابةً، فإن الخدمات لا تُقدَّم مع التزامات مخصصة للمؤسسات أو للأجهزة الطبية أو للأرشفة أو للاستضافة المنظمة.",
        },
      ],
    },
    {
      id: "accounts",
      title: {
        en: "3. Eligibility, accounts, and security",
        ar: "3. الأهلية والحسابات والأمان",
      },
      bullets: [
        {
          en: "You must provide accurate, current, and complete information for your account and keep it updated.",
          ar: "يجب أن تقدم معلومات دقيقة وحديثة وكاملة لحسابك وأن تحافظ على تحديثها.",
        },
        {
          en: "You are responsible for maintaining the confidentiality of your credentials and for activity under your account.",
          ar: "أنت مسؤول عن الحفاظ على سرية بيانات الدخول وعن جميع الأنشطة التي تتم من خلال حسابك.",
        },
        {
          en: "If you believe your account has been compromised, you must promptly change your credentials and notify Halaty.",
          ar: "إذا اعتقدت أن حسابك تعرض للاختراق، فيجب عليك تغيير بيانات الدخول فوراً وإبلاغ حالتي.",
        },
        {
          en: "If you are using the Services on behalf of a child or a person who cannot manage the account independently, you confirm that you are a parent, guardian, or otherwise legally authorized to act for that person.",
          ar: "إذا كنت تستخدم الخدمات نيابةً عن طفل أو عن شخص لا يستطيع إدارة الحساب بشكل مستقل، فإنك تؤكد أنك والد أو وصي أو مخول نظاماً للتصرف نيابةً عنه.",
        },
      ],
    },
    {
      id: "family",
      title: {
        en: "4. Family profiles and third-party data",
        ar: "4. الملفات العائلية وبيانات الغير",
      },
      paragraphs: [
        {
          en: "Halaty may let you manage records for family members or other people. You may only create, upload, edit, or share records for another person if you are legally authorized to do so.",
          ar: "قد تتيح لك حالتي إدارة سجلات أفراد العائلة أو أشخاص آخرين. ولا يجوز لك إنشاء أو رفع أو تعديل أو مشاركة سجلات تخص شخصاً آخر إلا إذا كنت مخولاً قانونياً بذلك.",
        },
      ],
      bullets: [
        {
          en: "You are responsible for obtaining any consent, parental authorization, or other permission required for the data you manage.",
          ar: "أنت مسؤول عن الحصول على أي موافقة أو تفويض أبوي أو أي إذن آخر لازم للبيانات التي تديرها.",
        },
        {
          en: "You must ensure that recipients of shared records are people you intend to authorize.",
          ar: "يجب عليك التأكد من أن مستلمي السجلات المشتركة هم الأشخاص الذين تقصد تفويضهم.",
        },
      ],
    },
    {
      id: "medical-disclaimer",
      title: {
        en: "5. Important medical disclaimer",
        ar: "5. إخلاء مسؤولية طبي مهم",
      },
      paragraphs: [
        {
          en: "Halaty is not a hospital, clinic, pharmacy, laboratory, insurance company, or emergency service. Halaty does not provide medical care, medical advice, diagnosis, treatment, or prescription services.",
          ar: "حالتي ليست مستشفى أو عيادة أو صيدلية أو مختبراً أو شركة تأمين أو خدمة طوارئ. ولا تقدم حالتي رعاية طبية أو نصيحة طبية أو تشخيصاً أو علاجاً أو وصفات طبية.",
        },
        {
          en: "AI-generated summaries, extracted data, search results, chat responses, and imaging previews are for organizational or informational support only. They may be incomplete, delayed, or inaccurate and must be independently verified by a qualified healthcare professional.",
          ar: "الملخصات والبيانات المستخرجة ونتائج البحث وردود الدردشة ومعاينات الصور الطبية الناتجة عن الذكاء الاصطناعي هي لأغراض تنظيمية أو معلوماتية فقط. وقد تكون غير مكتملة أو متأخرة أو غير دقيقة، ويجب التحقق منها بشكل مستقل بواسطة مختص صحي مؤهل.",
        },
      ],
      note: {
        en: "Do not rely on Halaty for emergencies or diagnostic decisions. If you have a medical emergency, contact emergency services immediately.",
        ar: "لا تعتمد على حالتي في الحالات الطارئة أو القرارات التشخيصية. وإذا كانت لديك حالة طبية طارئة فاتصل بخدمات الطوارئ فوراً.",
      },
    },
    {
      id: "content",
      title: {
        en: "6. Your content and permissions",
        ar: "6. محتواك والصلاحيات الممنوحة",
      },
      paragraphs: [
        {
          en: "You retain ownership of the records, files, text, images, audio, and other content you upload or submit to Halaty.",
          ar: "تبقى ملكية السجلات والملفات والنصوص والصور والصوتيات وأي محتوى آخر تقوم برفعه أو إرساله إلى حالتي لك.",
        },
        {
          en: "You grant Halaty a limited, non-exclusive right to host, store, reproduce, process, analyze, transmit, back up, and display your content as needed to operate, secure, support, and improve the Services, including to generate AI-assisted outputs that you request.",
          ar: "أنت تمنح حالتي حقاً محدوداً وغير حصري لاستضافة محتواك وتخزينه ونسخه ومعالجته وتحليله ونقله والاحتفاظ بنسخ احتياطية منه وعرضه بالقدر اللازم لتشغيل الخدمات وتأمينها ودعمها وتحسينها، بما في ذلك توليد المخرجات المدعومة بالذكاء الاصطناعي التي تطلبها.",
        },
      ],
      bullets: [
        {
          en: "You represent that you have the rights and permissions needed for all content you upload or share.",
          ar: "أنت تقر بأن لديك الحقوق والأذونات اللازمة لجميع المحتويات التي ترفعها أو تشاركها.",
        },
        {
          en: "You must not upload unlawful, infringing, malicious, or misleading material.",
          ar: "يُحظر عليك رفع مواد غير قانونية أو منتهكة للحقوق أو ضارة أو مضللة.",
        },
      ],
    },
    {
      id: "sharing",
      title: {
        en: "7. Sharing links and public access",
        ar: "7. روابط المشاركة والوصول العام",
      },
      paragraphs: [
        {
          en: "Halaty may allow you to create share links, QR codes, downloadable exports, or password-protected pages that expose selected records to third parties such as doctors, family members, or other authorized viewers.",
          ar: "قد تتيح لك حالتي إنشاء روابط مشاركة أو رموز QR أو ملفات قابلة للتنزيل أو صفحات محمية بكلمة مرور تعرض سجلات محددة لأطراف ثالثة مثل الأطباء أو أفراد العائلة أو غيرهم من المشاهدين المصرح لهم.",
        },
      ],
      bullets: [
        {
          en: "You are responsible for the share settings you choose, including whether a link is public, password-protected, or time-limited.",
          ar: "أنت مسؤول عن إعدادات المشاركة التي تختارها، بما في ذلك ما إذا كان الرابط عاماً أو محمياً بكلمة مرور أو محدوداً بزمن.",
        },
        {
          en: "Anyone who receives a valid share link or password may be able to access the shared data until the share expires or is revoked.",
          ar: "أي شخص يحصل على رابط مشاركة صالح أو كلمة مرور قد يتمكن من الوصول إلى البيانات المشتركة إلى أن تنتهي المشاركة أو يتم إلغاؤها.",
        },
        {
          en: "You should revoke sharing immediately if access was sent to the wrong person or is no longer needed.",
          ar: "يجب عليك إلغاء المشاركة فوراً إذا أُرسلت صلاحية الوصول إلى الشخص الخطأ أو لم تعد هناك حاجة إليها.",
        },
      ],
    },
    {
      id: "billing",
      title: {
        en: "8. Plans, billing, and AI usage",
        ar: "8. الخطط والفوترة واستخدام الذكاء الاصطناعي",
      },
      paragraphs: [
        {
          en: "Some features are free and others require a paid subscription. Paid plans may renew monthly or yearly, and the amount due may be charged automatically through our billing provider until you cancel.",
          ar: "بعض الميزات مجانية وبعضها يتطلب اشتراكاً مدفوعاً. وقد تتجدد الخطط المدفوعة شهرياً أو سنوياً، وقد يتم تحصيل المبلغ المستحق تلقائياً من خلال مزود الفوترة حتى تقوم بالإلغاء.",
        },
        {
          en: "Unless we state otherwise in the product or as required by law, cancellations take effect at the end of the current billing period, and fees already paid are non-refundable.",
          ar: "ما لم نذكر خلاف ذلك داخل المنتج أو يقتضيه النظام، فإن الإلغاءات تسري في نهاية فترة الفوترة الحالية، وتكون الرسوم المدفوعة غير قابلة للاسترداد.",
        },
      ],
      bullets: [
        {
          en: "Plan limits may cover storage, number of profiles, records, scans, shares, voice notes, and AI usage.",
          ar: "قد تشمل حدود الخطط سعة التخزين وعدد الملفات الشخصية والسجلات والفحوصات والمشاركات والملاحظات الصوتية واستخدام الذكاء الاصطناعي.",
        },
        {
          en: "AI features may use credits, quotas, or fair-use limits and may stop working if those limits are reached or if the feature is unavailable.",
          ar: "قد تستخدم ميزات الذكاء الاصطناعي أرصدة أو حصصاً أو حدود استخدام عادلة، وقد تتوقف عن العمل إذا تم بلوغ تلك الحدود أو إذا أصبحت الميزة غير متاحة.",
        },
      ],
    },
    {
      id: "acceptable-use",
      title: {
        en: "9. Acceptable use",
        ar: "9. الاستخدام المقبول",
      },
      bullets: [
        {
          en: "Do not misuse the Services, interfere with security, attempt unauthorized access, or upload malware or harmful code.",
          ar: "لا تُسئ استخدام الخدمات ولا تتدخل في الأمان ولا تحاول الوصول غير المصرح به ولا ترفع برمجيات خبيثة أو تعليمات ضارة.",
        },
        {
          en: "Do not use Halaty to violate another person's privacy, confidentiality, intellectual property, or legal rights.",
          ar: "لا تستخدم حالتي بما ينتهك خصوصية شخص آخر أو سريته أو حقوقه الفكرية أو حقوقه النظامية.",
        },
        {
          en: "Do not misrepresent AI outputs as verified clinical conclusions or use the Services in a way that could mislead patients or healthcare professionals.",
          ar: "لا تقدّم مخرجات الذكاء الاصطناعي على أنها نتائج سريرية مؤكدة، ولا تستخدم الخدمات بطريقة قد تضلل المرضى أو المختصين الصحيين.",
        },
      ],
    },
    {
      id: "availability",
      title: {
        en: "10. Availability, pre-release features, and backups",
        ar: "10. التوافر والميزات ما قبل الإطلاق والنسخ الاحتياطية",
      },
      paragraphs: [
        {
          en: "We aim to keep the Services available, but uptime is not guaranteed. Maintenance, outages, third-party failures, security events, or infrastructure changes may affect availability or performance.",
          ar: "نسعى إلى إبقاء الخدمات متاحة، لكننا لا نضمن استمرارية التشغيل. وقد تؤثر الصيانة أو الانقطاعات أو أعطال الأطراف الثالثة أو الأحداث الأمنية أو تغييرات البنية التحتية في التوافر أو الأداء.",
        },
        {
          en: "You should keep independent copies of important medical records, original files, and source documents. Halaty is not a substitute for your own backup, retention, or records-management process.",
          ar: "يجب عليك الاحتفاظ بنسخ مستقلة من السجلات الطبية المهمة والملفات الأصلية والمستندات المصدرية. ولا تُعد حالتي بديلاً عن إجراءاتك الخاصة للنسخ الاحتياطي أو الاحتفاظ أو إدارة السجلات.",
        },
      ],
    },
    {
      id: "termination",
      title: {
        en: "11. Suspension and termination",
        ar: "11. التعليق والإنهاء",
      },
      paragraphs: [
        {
          en: "We may suspend or terminate access to the Services if we reasonably believe you violated these Terms, created security risk, used the Services unlawfully, or exposed Halaty or others to harm.",
          ar: "يجوز لنا تعليق الوصول إلى الخدمات أو إنهاؤه إذا اعتقدنا بشكل معقول أنك خالفت هذه الشروط أو أنشأت خطراً أمنياً أو استخدمت الخدمات بشكل غير قانوني أو عرضت حالتي أو غيرها للضرر.",
        },
        {
          en: "You may stop using the Services at any time. Provisions that by their nature should survive termination will continue to apply, including ownership, disclaimers, liability limits, and dispute terms.",
          ar: "يجوز لك التوقف عن استخدام الخدمات في أي وقت. وستظل الأحكام التي يفترض بطبيعتها أن تستمر بعد الإنهاء سارية، بما في ذلك الملكية وإخلاءات المسؤولية وحدود المسؤولية وأحكام النزاعات.",
        },
      ],
    },
    {
      id: "indemnity",
      title: {
        en: "12. Indemnification",
        ar: "12. التعويض",
      },
      paragraphs: [
        {
          en: "To the maximum extent permitted by law, you will defend, indemnify, and hold harmless Halaty and its operators, personnel, contractors, and service providers from claims, liabilities, damages, losses, and reasonable costs arising from or related to your content, your misuse of the Services, your breach of these Terms, your unlawful handling of another person's data, or your violation of any privacy, confidentiality, intellectual property, or other rights.",
          ar: "إلى أقصى حد يسمح به النظام، فإنك تلتزم بالدفاع عن حالتي ومشغليها وموظفيها ومتعاقديها ومزودي خدماتها وتعويضهم وإبراء ذمتهم من المطالبات والالتزامات والأضرار والخسائر والتكاليف المعقولة الناشئة عن أو المرتبطة بمحتواك أو بإساءتك استخدام الخدمات أو بمخالفتك لهذه الشروط أو بمعالجتك غير النظامية لبيانات الغير أو بانتهاكك لأي حقوق خصوصية أو سرية أو ملكية فكرية أو غيرها.",
        },
      ],
    },
    {
      id: "liability",
      title: {
        en: "13. Disclaimers and limitation of liability",
        ar: "13. إخلاءات المسؤولية وحدودها",
      },
      paragraphs: [
        {
          en: "To the maximum extent permitted by law, the Services are provided on an \"as is\" and \"as available\" basis without warranties of uninterrupted availability, accuracy, fitness for a particular purpose, or non-infringement.",
          ar: "إلى أقصى حد يسمح به النظام، تُقدم الخدمات على أساس \"كما هي\" و\"حسب التوافر\" دون أي ضمانات بشأن الاستمرارية أو الدقة أو الملاءمة لغرض معين أو عدم التعدي.",
        },
        {
          en: "To the maximum extent permitted by law, Halaty will not be liable for indirect, incidental, special, consequential, exemplary, or punitive damages, or for losses arising from medical decisions, source-document errors, data loss outside Halaty's reasonable control, third-party provider failures, or sharing choices made by you.",
          ar: "إلى أقصى حد يسمح به النظام، لا تتحمل حالتي مسؤولية الأضرار غير المباشرة أو العرضية أو الخاصة أو التبعية أو الجزائية، أو عن الخسائر الناشئة عن القرارات الطبية أو أخطاء المستندات الأصلية أو فقدان البيانات خارج نطاق السيطرة المعقولة لحالتي أو إخفاقات مزودي الأطراف الثالثة أو خيارات المشاركة التي تقوم بها أنت.",
        },
        {
          en: "If Halaty is found liable despite the limitation above, Halaty's aggregate liability for claims arising out of the Services will not exceed the total amount you paid to Halaty for the relevant paid Services during the 12 months before the event giving rise to the claim.",
          ar: "إذا ثبتت مسؤولية حالتي رغم ما سبق، فلن يتجاوز إجمالي مسؤوليتها عن المطالبات الناشئة عن الخدمات مجموع المبالغ التي دفعتها إلى حالتي مقابل الخدمات المدفوعة ذات الصلة خلال الاثني عشر شهراً السابقة للحدث محل المطالبة.",
        },
      ],
    },
    {
      id: "law",
      title: {
        en: "14. Governing law and disputes",
        ar: "14. النظام الواجب التطبيق والنزاعات",
      },
      paragraphs: [
        {
          en: "Unless mandatory law requires otherwise, these Terms are governed by the laws and regulations applicable in the Kingdom of Saudi Arabia, and disputes will be submitted to the competent courts in the Kingdom of Saudi Arabia.",
          ar: "ما لم يقتض النظام الإلزامي خلاف ذلك، تخضع هذه الشروط للأنظمة واللوائح المطبقة في المملكة العربية السعودية، وتُعرض النزاعات على المحاكم المختصة في المملكة العربية السعودية.",
        },
      ],
    },
    {
      id: "complaints",
      title: {
        en: "15. Contact and complaints",
        ar: "15. التواصل والشكاوى",
      },
      paragraphs: [
        {
          en: "If you have a complaint, claim, or legal concern relating to the Services, contact Halaty first at support@halaty.org and include enough detail for us to investigate and respond.",
          ar: "إذا كان لديك شكوى أو مطالبة أو ملاحظة نظامية تتعلق بالخدمات، فتواصل أولاً مع حالتي عبر support@halaty.org مع تزويدنا بتفاصيل كافية للتحقيق والرد.",
        },
        {
          en: "We may ask for information reasonably necessary to verify your identity, authority, or ownership of the relevant account, records, or share link before taking action.",
          ar: "قد نطلب معلومات لازمة بشكل معقول للتحقق من هويتك أو صلاحيتك أو ملكيتك للحساب أو السجلات أو رابط المشاركة ذي الصلة قبل اتخاذ أي إجراء.",
        },
      ],
    },
    {
      id: "updates",
      title: {
        en: "16. Changes to these Terms",
        ar: "16. التغييرات على هذه الشروط",
      },
      paragraphs: [
        {
          en: "We may update these Terms from time to time. The updated version becomes effective when posted unless we specify a later effective date. Continued use of the Services after the effective date means you accept the updated Terms.",
          ar: "يجوز لنا تحديث هذه الشروط من وقت لآخر. وتصبح النسخة المحدثة نافذة عند نشرها ما لم نحدد تاريخ نفاذ لاحقاً. ويعني استمرارك في استخدام الخدمات بعد تاريخ النفاذ أنك تقبل الشروط المحدثة.",
        },
      ],
    },
  ],
};

export const PRIVACY_DOCUMENT: LegalDocument = {
  slug: "privacy",
  badge: {
    en: "Privacy Policy",
    ar: "سياسة الخصوصية",
  },
  title: {
    en: "How Halaty handles personal and health data",
    ar: "كيف تتعامل حالتي مع البيانات الشخصية والصحية",
  },
  summary: {
    en: "This Privacy Policy explains what data Halaty collects, why it is used, who receives it, how long it is kept, and what choices you have.",
    ar: "توضح سياسة الخصوصية هذه ما هي البيانات التي تجمعها حالتي، ولماذا تُستخدم، ومن قد يستلمها، ومدة الاحتفاظ بها، وما هي الخيارات المتاحة لك.",
  },
  lastUpdated: {
    en: "Last updated: May 23, 2026",
    ar: "آخر تحديث: 23 مايو 2026",
  },
  highlightLabel: {
    en: "What this policy focuses on",
    ar: "ما الذي تركز عليه هذه السياسة",
  },
  highlights: [
    {
      en: "Sensitive health records, uploaded files, AI-assisted processing, sharing links, subscription data, and account security.",
      ar: "السجلات الصحية الحساسة، والملفات المرفوعة، والمعالجة المدعومة بالذكاء الاصطناعي، وروابط المشاركة، وبيانات الاشتراك، وأمان الحساب.",
    },
    {
      en: "Operational uses needed to provide the platform, secure accounts, process payments, and support users.",
      ar: "الاستخدامات التشغيلية اللازمة لتقديم المنصة وتأمين الحسابات ومعالجة المدفوعات ودعم المستخدمين.",
    },
    {
      en: "Your rights to access, correct, delete, and manage your data, subject to applicable law and operational requirements.",
      ar: "حقوقك في الوصول إلى بياناتك وتصحيحها وحذفها وإدارتها، وفقاً للنظام المطبق ومتطلبات التشغيل.",
    },
  ],
  relatedLabel: {
    en: "Related pages",
    ar: "صفحات مرتبطة",
  },
  relatedLinks: [
    {
      href: "/terms",
      label: {
        en: "Terms & Conditions",
        ar: "الشروط والأحكام",
      },
      description: {
        en: "The contractual rules for using Halaty and its subscriptions, sharing, and AI features.",
        ar: "القواعد التعاقدية لاستخدام حالتي واشتراكاته وميزات المشاركة والذكاء الاصطناعي.",
      },
    },
  ],
  contactLabel: {
    en: "Privacy questions or requests",
    ar: "استفسارات أو طلبات الخصوصية",
  },
  contactText: {
    en: "support@halaty.org",
    ar: "support@halaty.org",
  },
  sections: [
    {
      id: "scope",
      title: {
        en: "1. Scope of this Policy",
        ar: "1. نطاق هذه السياسة",
      },
      paragraphs: [
        {
          en: "This Privacy Policy applies to Halaty's websites, applications, hosted services, and other interactions where Halaty acts as the controller or operator of personal data.",
          ar: "تنطبق سياسة الخصوصية هذه على مواقع حالتي وتطبيقاتها وخدماتها المستضافة وغيرها من الحالات التي تعمل فيها حالتي بصفة المتحكم أو المشغل للبيانات الشخصية.",
        },
        {
          en: "Because Halaty is built for personal health records, some of the data you provide may include sensitive health information. Please do not upload or share data about another person unless you are authorized to do so.",
          ar: "ونظراً لأن حالتي مبنية لإدارة السجلات الصحية الشخصية، فقد تتضمن بعض البيانات التي تقدمها معلومات صحية حساسة. ويُرجى عدم رفع أو مشاركة بيانات تخص شخصاً آخر إلا إذا كنت مخولاً بذلك.",
        },
        {
          en: "Halaty is an individual-run service based in the Kingdom of Saudi Arabia. In this Policy, \"Halaty,\" \"we,\" \"us,\" and \"our\" refer to its operator. You can reach us about any privacy matter at support@halaty.org.",
          ar: "حالتي خدمة يُشغّلها فرد ومقرّها المملكة العربية السعودية. ويُقصد في هذه السياسة بـ \"حالتي\" و\"نحن\" و\"لنا\" و\"خاصتنا\" مُشغّلها. ويمكنك التواصل معنا بشأن أي أمر يتعلق بالخصوصية عبر support@halaty.org.",
        },
      ],
    },
    {
      id: "collect",
      title: {
        en: "2. Data Halaty may collect",
        ar: "2. البيانات التي قد تجمعها حالتي",
      },
      bullets: [
        {
          en: "Account and identity data, such as your name, email address, authentication identifiers, and security settings.",
          ar: "بيانات الحساب والهوية، مثل الاسم والبريد الإلكتروني ومعرفات تسجيل الدخول وإعدادات الأمان.",
        },
        {
          en: "Profile and health data, such as dates of birth, medications, notes, lab information, diagnoses, imaging metadata, and family profile details that you enter or upload.",
          ar: "بيانات الملف الصحي، مثل تاريخ الميلاد والأدوية والملاحظات ومعلومات التحاليل والتشخيصات وبيانات الصور الطبية وتفاصيل الملفات العائلية التي تدخلها أو ترفعها.",
        },
        {
          en: "Files and media, including PDFs, images, DICOM files, thumbnails, and voice notes.",
          ar: "الملفات والوسائط، بما في ذلك ملفات PDF والصور وملفات DICOM والصور المصغرة والملاحظات الصوتية.",
        },
        {
          en: "Sharing and access data, such as share links, expiration choices, password-protection status, download activity, and share access logs.",
          ar: "بيانات المشاركة والوصول، مثل روابط المشاركة وخيارات الانتهاء وحالة الحماية بكلمة مرور وأنشطة التنزيل وسجلات الوصول.",
        },
        {
          en: "Billing and subscription data, such as plan selection, billing interval, subscription status, and billing-provider identifiers.",
          ar: "بيانات الفوترة والاشتراك، مثل الخطة المختارة وفترة الفوترة وحالة الاشتراك ومعرفات مزود الفوترة.",
        },
        {
          en: "Support and communications data, such as messages you send to Halaty through contact forms or support channels.",
          ar: "بيانات الدعم والتواصل، مثل الرسائل التي ترسلها إلى حالتي عبر نماذج التواصل أو قنوات الدعم.",
        },
        {
          en: "Technical and usage data, such as device or browser details, session and authentication events, language preference, and product analytics necessary to operate and secure the Services.",
          ar: "البيانات التقنية وبيانات الاستخدام، مثل تفاصيل الجهاز أو المتصفح وأحداث الجلسة والمصادقة وتفضيل اللغة وتحليلات المنتج اللازمة لتشغيل الخدمات وتأمينها.",
        },
      ],
    },
    {
      id: "use",
      title: {
        en: "3. How Halaty uses personal data",
        ar: "3. كيف تستخدم حالتي البيانات الشخصية",
      },
      bullets: [
        {
          en: "To create and manage accounts, authenticate users, and protect account security.",
          ar: "لإنشاء الحسابات وإدارتها ومصادقة المستخدمين وحماية أمان الحساب.",
        },
        {
          en: "To store, organize, display, search, export, and share health records and related files at your direction.",
          ar: "لتخزين السجلات الصحية والملفات المرتبطة بها وتنظيمها وعرضها والبحث فيها وتصديرها ومشاركتها وفقاً لتوجيهك.",
        },
        {
          en: "To process uploaded documents, voice notes, and prompts using automation or AI-assisted features that you request.",
          ar: "لمعالجة المستندات والملاحظات الصوتية والطلبات التي ترفعها باستخدام الأتمتة أو الميزات المدعومة بالذكاء الاصطناعي التي تطلبها.",
        },
        {
          en: "To deliver subscriptions, process billing, detect abuse, enforce plan limits, and maintain service operations.",
          ar: "لتقديم الاشتراكات ومعالجة الفوترة واكتشاف إساءة الاستخدام وفرض حدود الخطط والحفاظ على تشغيل الخدمة.",
        },
        {
          en: "To respond to support requests, troubleshoot issues, improve reliability, and comply with legal or regulatory obligations.",
          ar: "للرد على طلبات الدعم وحل المشكلات وتحسين الاعتمادية والامتثال للالتزامات النظامية أو التنظيمية.",
        },
      ],
    },
    {
      id: "legal-basis",
      title: {
        en: "4. Grounds for processing",
        ar: "4. أسس المعالجة",
      },
      paragraphs: [
        {
          en: "Halaty may process personal data as needed to provide requested Services, perform a contract with you, operate the account you created, comply with legal obligations, protect security, and prevent misuse.",
          ar: "قد تعالج حالتي البيانات الشخصية بالقدر اللازم لتقديم الخدمات المطلوبة وتنفيذ العلاقة التعاقدية معك وتشغيل الحساب الذي أنشأته والامتثال للالتزامات النظامية وحماية الأمان ومنع إساءة الاستخدام.",
        },
        {
          en: "Because your health records are sensitive personal data, Halaty processes them and transfers them to the AI and infrastructure providers described below ONLY on the basis of your explicit consent, which you give at sign-up and may withdraw at any time. Consent to process sensitive data is not a condition for using unrelated parts of the Services. Withdrawing consent does not affect processing already carried out, and may mean AI-assisted features can no longer be provided.",
          ar: "ولأن سجلاتك الصحية تُعدّ بيانات شخصية حساسة، فإن حالتي تعالجها وتنقلها إلى مزودي الذكاء الاصطناعي والبنية التحتية الموضحين أدناه بناءً على موافقتك الصريحة فقط، التي تمنحها عند التسجيل ويمكنك سحبها في أي وقت. ولا تُعدّ الموافقة على معالجة البيانات الحساسة شرطًا لاستخدام الأجزاء غير المرتبطة من الخدمات. ولا يؤثر سحب الموافقة على المعالجة التي تمت بالفعل، وقد يعني تعذُّر تقديم الميزات المدعومة بالذكاء الاصطناعي.",
        },
      ],
    },
    {
      id: "sharing",
      title: {
        en: "5. When data may be shared",
        ar: "5. متى قد تتم مشاركة البيانات",
      },
      bullets: [
        {
          en: "With service providers that help operate Halaty, such as hosting, storage, authentication, billing, analytics, support, email, or infrastructure providers. These may include providers such as Supabase, Whop, PostHog, Sentry, Resend, and approved infrastructure or AI providers.",
          ar: "مع مزودي الخدمات الذين يساعدون في تشغيل حالتي، مثل مزودي الاستضافة والتخزين والمصادقة والفوترة والتحليلات والدعم والبريد الإلكتروني والبنية التحتية. وقد يشمل ذلك مزودين مثل Supabase وWhop وPostHog وSentry وResend ومزودي البنية التحتية أو الذكاء الاصطناعي المعتمدين.",
        },
        {
          en: "With AI and automation providers or local processing infrastructure used to generate the extraction, organization, or chat features you request.",
          ar: "مع مزودي الذكاء الاصطناعي والأتمتة أو البنية المحلية المستخدمة لتوليد ميزات الاستخراج أو التنظيم أو الدردشة التي تطلبها.",
        },
        {
          en: "With people or organizations you choose to share records with, such as doctors, family members, or other viewers who receive a valid link or password.",
          ar: "مع الأشخاص أو الجهات التي تختار مشاركة السجلات معها، مثل الأطباء أو أفراد العائلة أو غيرهم من المشاهدين الذين يحصلون على رابط أو كلمة مرور صالحة.",
        },
        {
          en: "When required to comply with law, protect rights, investigate abuse, or respond to lawful requests from authorities.",
          ar: "عندما يكون ذلك مطلوباً للامتثال للنظام أو لحماية الحقوق أو للتحقيق في إساءة الاستخدام أو للرد على الطلبات النظامية الصادرة من الجهات المختصة.",
        },
      ],
    },
    {
      id: "ai-health",
      title: {
        en: "6. Sensitive health data and AI processing",
        ar: "6. البيانات الصحية الحساسة ومعالجة الذكاء الاصطناعي",
      },
      paragraphs: [
        {
          en: "Health records may contain sensitive personal data. When you use Halaty's AI-assisted features, parts of your files, metadata, or prompts may be processed by Halaty's AI stack or approved third-party providers to generate extraction, search, or chat responses.",
          ar: "قد تحتوي السجلات الصحية على بيانات شخصية حساسة. وعند استخدامك لميزات حالتي المدعومة بالذكاء الاصطناعي، قد تتم معالجة أجزاء من ملفاتك أو بياناتك الوصفية أو طلباتك بواسطة منظومة الذكاء الاصطناعي الخاصة بحالتي أو مزودي خدمات معتمدين لتوليد الاستخراج أو البحث أو ردود الدردشة.",
        },
        {
          en: "You should review AI-generated outputs before relying on them. AI outputs may contain mistakes, omissions, or incorrect inferences.",
          ar: "يجب عليك مراجعة المخرجات المولدة بالذكاء الاصطناعي قبل الاعتماد عليها. فقد تتضمن هذه المخرجات أخطاء أو سهوًا أو استنتاجات غير صحيحة.",
        },
      ],
    },
    {
      id: "transfers",
      title: {
        en: "7. International transfers and third-party infrastructure",
        ar: "7. النقل الدولي والبنية التحتية للأطراف الثالثة",
      },
      paragraphs: [
        {
          en: "Your data, including health records, is stored and processed outside the Kingdom of Saudi Arabia by our hosting, AI, billing, and communication providers. We do this based on your consent and rely on those providers' security and data-protection terms to safeguard it.",
          ar: "تُخزَّن بياناتك، بما في ذلك سجلاتك الصحية، وتُعالَج خارج المملكة العربية السعودية عبر مزودي الاستضافة والذكاء الاصطناعي والفوترة والتواصل لدينا. ونقوم بذلك بناءً على موافقتك، ونعتمد على ما لدى هؤلاء المزودين من تدابير أمان وشروط لحماية البيانات.",
        },
      ],
    },
    {
      id: "retention",
      title: {
        en: "8. Retention",
        ar: "8. الاحتفاظ بالبيانات",
      },
      paragraphs: [
        {
          en: "Halaty may retain personal data for as long as needed to provide the Services, maintain account history, support sharing and billing records, resolve disputes, enforce agreements, secure the platform, and comply with legal obligations.",
          ar: "قد تحتفظ حالتي بالبيانات الشخصية للمدة اللازمة لتقديم الخدمات والحفاظ على سجل الحساب ودعم سجلات المشاركة والفوترة وحل النزاعات وإنفاذ الاتفاقيات وتأمين المنصة والامتثال للالتزامات النظامية.",
        },
        {
          en: "When retention is no longer necessary and deletion is permitted, Halaty may delete, anonymize, or de-identify data.",
          ar: "وعندما لا تعود الحاجة إلى الاحتفاظ قائمة ويكون الحذف مسموحاً، قد تقوم حالتي بحذف البيانات أو إخفاء هويتها أو تحويلها إلى بيانات غير معرفية.",
        },
        {
          en: "Backups, logs, security records, invoices, and audit trails may remain for a reasonable additional period where needed for restoration, fraud prevention, security, dispute resolution, or legal compliance.",
          ar: "قد تبقى النسخ الاحتياطية والسجلات وسجلات الأمان والفواتير وآثار التدقيق لفترة إضافية معقولة عند الحاجة للاستعادة أو منع الاحتيال أو الأمان أو حل النزاعات أو الامتثال النظامي.",
        },
      ],
    },
    {
      id: "rights",
      title: {
        en: "9. Your rights and choices",
        ar: "9. حقوقك وخياراتك",
      },
      bullets: [
        {
          en: "Access and review the data in your account.",
          ar: "الوصول إلى البيانات الموجودة في حسابك ومراجعتها.",
        },
        {
          en: "Correct or update profile details and health records that you control.",
          ar: "تصحيح أو تحديث تفاصيل الملف الشخصي والسجلات الصحية التي تتحكم بها.",
        },
        {
          en: "Delete content, close your account, or request deletion where applicable.",
          ar: "حذف المحتوى أو إغلاق حسابك أو طلب الحذف عندما يكون ذلك قابلاً للتطبيق.",
        },
        {
          en: "Manage share links, passwords, and sharing permissions directly inside the product.",
          ar: "إدارة روابط المشاركة وكلمات المرور وصلاحيات المشاركة مباشرة داخل المنتج.",
        },
        {
          en: "Contact Halaty to ask questions, exercise applicable privacy rights, or withdraw consent where processing depends on consent.",
          ar: "التواصل مع حالتي لطرح الأسئلة أو ممارسة حقوق الخصوصية المطبقة أو سحب الموافقة عندما تعتمد المعالجة عليها.",
        },
        {
          en: "Obtain a copy of your personal data in a clear, readable, commonly used electronic format, where technically feasible.",
          ar: "الحصول على نسخة من بياناتك الشخصية بصيغة واضحة ومقروءة وشائعة الاستخدام إلكترونيًا، متى ما كان ذلك ممكنًا من الناحية التقنية.",
        },
        {
          en: "Halaty aims to respond to verified privacy requests within 30 days of receiving them; this period may be extended once where reasonably necessary, and you will be informed.",
          ar: "تسعى حالتي للرد على طلبات الخصوصية المُتحقَّق منها خلال (30) يومًا من استلامها، ويجوز تمديد هذه المدة مرة واحدة عند الحاجة المعقولة مع إشعارك بذلك.",
        },
        {
          en: "Halaty may request information reasonably necessary to verify identity, authority, or account ownership before fulfilling a privacy request, and some requests may be limited by law, security needs, or the rights of others.",
          ar: "قد تطلب حالتي معلومات لازمة بشكل معقول للتحقق من الهوية أو الصلاحية أو ملكية الحساب قبل تنفيذ طلب الخصوصية، وقد تكون بعض الطلبات محدودة بموجب النظام أو مقتضيات الأمان أو حقوق الغير.",
        },
      ],
    },
    {
      id: "security",
      title: {
        en: "10. Security",
        ar: "10. الأمان",
      },
      paragraphs: [
        {
          en: "Halaty uses technical and organizational measures intended to help protect personal data. However, no system is perfectly secure, and Halaty cannot guarantee absolute security.",
          ar: "تستخدم حالتي إجراءات تقنية وتنظيمية تهدف إلى المساعدة في حماية البيانات الشخصية. ومع ذلك، لا يوجد نظام آمن بشكل مطلق، ولا يمكن لحالتي أن تضمن الأمان الكامل.",
        },
      ],
    },
    {
      id: "cookies",
      title: {
        en: "11. Cookies, local storage, and similar technologies",
        ar: "11. ملفات تعريف الارتباط والتخزين المحلي والتقنيات المشابهة",
      },
      paragraphs: [
        {
          en: "Halaty may use cookies, secure session mechanisms, local storage, and similar technologies to keep you signed in, remember language preference, maintain application state, improve security, and understand service usage.",
          ar: "قد تستخدم حالتي ملفات تعريف الارتباط وآليات الجلسة الآمنة والتخزين المحلي والتقنيات المشابهة لإبقائك مسجلاً ولتذكر تفضيل اللغة والحفاظ على حالة التطبيق وتحسين الأمان وفهم استخدام الخدمة.",
        },
      ],
    },
    {
      id: "complaints",
      title: {
        en: "12. Privacy requests and complaints",
        ar: "12. طلبات الخصوصية والشكاوى",
      },
      paragraphs: [
        {
          en: "To submit a privacy question, request, or complaint, contact Halaty at support@halaty.org and include enough detail for us to identify the relevant account or records and respond appropriately.",
          ar: "لتقديم سؤال أو طلب أو شكوى تتعلق بالخصوصية، تواصل مع حالتي عبر support@halaty.org وقدم تفاصيل كافية لتمكيننا من تحديد الحساب أو السجلات المعنية والرد بشكل مناسب.",
        },
      ],
    },
    {
      id: "updates",
      title: {
        en: "13. Changes to this Policy",
        ar: "13. التغييرات على هذه السياسة",
      },
      paragraphs: [
        {
          en: "Halaty may update this Privacy Policy from time to time. The latest version will be posted on this page with an updated effective date.",
          ar: "يجوز لحالتي تحديث سياسة الخصوصية هذه من وقت لآخر. وسيتم نشر أحدث نسخة على هذه الصفحة مع تاريخ نفاذ محدث.",
        },
      ],
    },
  ],
};
