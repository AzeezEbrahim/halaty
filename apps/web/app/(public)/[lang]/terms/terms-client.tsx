"use client";

import { LegalDocumentPage } from "@/components/legal/legal-document-page";
import { TERMS_DOCUMENT } from "@/lib/legal-content";

export default function TermsPage() {
  return <LegalDocumentPage document={TERMS_DOCUMENT} />;
}
