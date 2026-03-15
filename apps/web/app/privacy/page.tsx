"use client";

import { LegalDocumentPage } from "@/components/legal/legal-document-page";
import { PRIVACY_DOCUMENT } from "@/lib/legal-content";

export default function PrivacyPage() {
  return <LegalDocumentPage document={PRIVACY_DOCUMENT} />;
}
