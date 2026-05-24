import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@workspace/supabase/server";
import { renderToBuffer } from "@react-pdf/renderer";
import bcrypt from "bcryptjs";
import { checkRateLimit } from "@/lib/rate-limit";
import { enforceShareLookupRateLimit } from "@/lib/share/lookup-guard";
import { applyProfileVisibility } from "@/lib/share/profile-visibility";
import {
  checkCaseStudyShareEligibility,
  revokeShareById,
} from "@/lib/queries/share-eligibility";
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
} from "@react-pdf/renderer";
import * as React from "react";

// PDF styles
const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 11,
    fontFamily: "Helvetica",
  },
  header: {
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    paddingBottom: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 10,
    color: "#6b7280",
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "bold",
    marginBottom: 10,
    color: "#1f2937",
  },
  infoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  infoItem: {
    width: "48%",
    marginBottom: 8,
  },
  infoLabel: {
    fontSize: 9,
    color: "#6b7280",
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 11,
    fontWeight: "medium",
  },
  allergiesBox: {
    backgroundColor: "#fef3c7",
    padding: 10,
    borderRadius: 4,
    marginTop: 10,
  },
  allergiesTitle: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#92400e",
    marginBottom: 4,
  },
  allergiesText: {
    fontSize: 10,
    color: "#92400e",
  },
  documentItem: {
    marginBottom: 12,
    padding: 10,
    backgroundColor: "#f9fafb",
    borderRadius: 4,
  },
  documentTitle: {
    fontSize: 11,
    fontWeight: "bold",
    marginBottom: 4,
  },
  documentMeta: {
    fontSize: 9,
    color: "#6b7280",
    marginBottom: 4,
  },
  aiSummary: {
    marginTop: 8,
    padding: 8,
    backgroundColor: "#eff6ff",
    borderRadius: 4,
  },
  aiSummaryTitle: {
    fontSize: 9,
    fontWeight: "bold",
    color: "#1e40af",
    marginBottom: 4,
  },
  aiSummaryText: {
    fontSize: 9,
    color: "#1e40af",
  },
  disclaimer: {
    marginTop: 30,
    padding: 15,
    backgroundColor: "#f3f4f6",
    borderRadius: 4,
  },
  disclaimerTitle: {
    fontSize: 9,
    fontWeight: "bold",
    marginBottom: 4,
  },
  disclaimerText: {
    fontSize: 8,
    color: "#6b7280",
    lineHeight: 1.4,
  },
  footer: {
    position: "absolute",
    bottom: 30,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
    paddingTop: 10,
  },
  footerText: {
    fontSize: 8,
    color: "#9ca3af",
  },
});

// Types
interface Profile {
  first_name: string | null;
  last_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  blood_type: string | null;
  allergies: string | null;
}

interface CaseStudy {
  id: string;
  title: string;
  description: string | null;
  created_at: string;
  profile: Profile | null;
}

interface DocumentItem {
  id: string;
  title: string;
  file_format: string;
  document_date: string | null;
  hospital_name: string | null;
  doctor_name: string | null;
  ai_summary: string | null;
}

interface ImagingItem {
  id: string;
  title: string;
  modality: string;
  study_date: string | null;
  body_part: string | null;
  ai_summary: string | null;
}

interface MedicationItem {
  id: string;
  name: string;
  dosage_amount: number | null;
  dosage_unit: string | null;
  frequency_count: number | null;
  frequency_unit: string | null;
  is_active: boolean;
  instructions: string | null;
  prescribed_by: string | null;
}

interface CaseStudyItem {
  include_ai_summary: boolean;
  document: DocumentItem | null;
  imaging_study: ImagingItem | null;
  medication: MedicationItem | null;
}

// Helper functions
function calculateAge(dob: string): number {
  const birthDate = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

// PDF Document Component
function MedicalReportPDF({
  caseStudy,
  items,
  shortCode,
}: {
  caseStudy: CaseStudy;
  items: CaseStudyItem[];
  shortCode: string;
}) {
  const patientName =
    (caseStudy.profile
      ? `${caseStudy.profile.first_name || ""} ${caseStudy.profile.last_name || ""}`.trim()
      : null) || "Unknown Patient";

  const documents = items.filter((item) => item.document !== null);
  const imaging = items.filter((item) => item.imaging_study !== null);
  const medications = items.filter((item) => item.medication !== null);

  return React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      { size: "A4", style: styles.page },
      // Header
      React.createElement(
        View,
        { style: styles.header },
        React.createElement(Text, { style: styles.title }, caseStudy.title),
        React.createElement(
          Text,
          { style: styles.subtitle },
          `Created: ${formatDate(caseStudy.created_at)}`
        )
      ),
      // Patient Information
      React.createElement(
        View,
        { style: styles.section },
        React.createElement(Text, { style: styles.sectionTitle }, "Patient Information"),
        React.createElement(
          View,
          { style: styles.infoGrid },
          React.createElement(
            View,
            { style: styles.infoItem },
            React.createElement(Text, { style: styles.infoLabel }, "Patient Name"),
            React.createElement(Text, { style: styles.infoValue }, patientName)
          ),
          caseStudy.profile?.date_of_birth &&
            React.createElement(
              View,
              { style: styles.infoItem },
              React.createElement(Text, { style: styles.infoLabel }, "Age"),
              React.createElement(
                Text,
                { style: styles.infoValue },
                `${calculateAge(caseStudy.profile.date_of_birth)} years`
              )
            ),
          caseStudy.profile?.gender &&
            React.createElement(
              View,
              { style: styles.infoItem },
              React.createElement(Text, { style: styles.infoLabel }, "Gender"),
              React.createElement(
                Text,
                { style: styles.infoValue },
                caseStudy.profile.gender.charAt(0).toUpperCase() + caseStudy.profile.gender.slice(1)
              )
            ),
          caseStudy.profile?.blood_type &&
            React.createElement(
              View,
              { style: styles.infoItem },
              React.createElement(Text, { style: styles.infoLabel }, "Blood Type"),
              React.createElement(Text, { style: styles.infoValue }, caseStudy.profile.blood_type)
            )
        ),
        // Allergies
        caseStudy.profile?.allergies &&
          React.createElement(
            View,
            { style: styles.allergiesBox },
            React.createElement(Text, { style: styles.allergiesTitle }, "Known Allergies"),
            React.createElement(Text, { style: styles.allergiesText }, caseStudy.profile.allergies)
          ),
      ),
      // Medical Imaging
      imaging.length > 0 &&
        React.createElement(
          View,
          { style: styles.section },
          React.createElement(
            Text,
            { style: styles.sectionTitle },
            `Medical Imaging (${imaging.length})`
          ),
          ...imaging.map((item, idx) =>
            React.createElement(
              View,
              { key: idx, style: styles.documentItem },
              React.createElement(
                Text,
                { style: styles.documentTitle },
                item.imaging_study?.title
              ),
              React.createElement(
                Text,
                { style: styles.documentMeta },
                [
                  item.imaging_study?.modality,
                  item.imaging_study?.body_part,
                  item.imaging_study?.study_date && formatDate(item.imaging_study.study_date),
                ]
                  .filter(Boolean)
                  .join(" | ")
              ),
              item.include_ai_summary &&
                item.imaging_study?.ai_summary &&
                React.createElement(
                  View,
                  { style: styles.aiSummary },
                  React.createElement(Text, { style: styles.aiSummaryTitle }, "AI Summary"),
                  React.createElement(
                    Text,
                    { style: styles.aiSummaryText },
                    item.imaging_study.ai_summary
                  )
                )
            )
          )
        ),
      // Documents
      documents.length > 0 &&
        React.createElement(
          View,
          { style: styles.section },
          React.createElement(
            Text,
            { style: styles.sectionTitle },
            `Medical Documents (${documents.length})`
          ),
          ...documents.map((item, idx) =>
            React.createElement(
              View,
              { key: idx, style: styles.documentItem },
              React.createElement(Text, { style: styles.documentTitle }, item.document?.title),
              React.createElement(
                Text,
                { style: styles.documentMeta },
                [
                  item.document?.file_format?.toUpperCase(),
                  item.document?.hospital_name,
                  item.document?.doctor_name,
                  item.document?.document_date && formatDate(item.document.document_date),
                ]
                  .filter(Boolean)
                  .join(" | ")
              ),
              item.include_ai_summary &&
                item.document?.ai_summary &&
                React.createElement(
                  View,
                  { style: styles.aiSummary },
                  React.createElement(Text, { style: styles.aiSummaryTitle }, "AI Summary"),
                  React.createElement(
                    Text,
                    { style: styles.aiSummaryText },
                    item.document.ai_summary
                  )
                )
            )
          )
        ),
      // Medications
      medications.length > 0 &&
        React.createElement(
          View,
          { style: styles.section },
          React.createElement(
            Text,
            { style: styles.sectionTitle },
            `Medications (${medications.length})`
          ),
          ...medications.map((item, idx) =>
            React.createElement(
              View,
              { key: idx, style: styles.documentItem },
              React.createElement(
                Text,
                { style: styles.documentTitle },
                item.medication?.name
              ),
              React.createElement(
                Text,
                { style: styles.documentMeta },
                [
                  item.medication?.dosage_amount && item.medication?.dosage_unit
                    ? `${item.medication.dosage_amount} ${item.medication.dosage_unit}`
                    : null,
                  item.medication?.frequency_unit
                    ? (item.medication.frequency_unit === "as_needed"
                      ? "As needed"
                      : item.medication.frequency_count
                        ? (item.medication.frequency_count === 1
                          ? ({ hour: "Hourly", day: "Daily", week: "Weekly", month: "Monthly", year: "Yearly" }[item.medication.frequency_unit] ?? item.medication.frequency_unit)
                          : `Every ${item.medication.frequency_count} ${item.medication.frequency_unit}s`)
                        : null)
                    : null,
                  item.medication?.is_active ? "Active" : "Inactive",
                  item.medication?.prescribed_by
                    ? `Prescribed by: ${item.medication.prescribed_by}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" | ")
              ),
              item.medication?.instructions &&
                React.createElement(
                  Text,
                  { style: { fontSize: 9, color: "#6b7280", marginTop: 4 } },
                  `Instructions: ${item.medication.instructions}`
                )
            )
          )
        ),
      // Disclaimer
      React.createElement(
        View,
        { style: styles.disclaimer },
        React.createElement(Text, { style: styles.disclaimerTitle }, "Medical Disclaimer"),
        React.createElement(
          Text,
          { style: styles.disclaimerText },
          "This report is for informational purposes only and does not constitute medical advice. All information should be verified by a qualified healthcare professional. AI-generated content may contain errors and should be independently verified."
        )
      ),
      // Footer
      React.createElement(
        View,
        { style: styles.footer, fixed: true },
        React.createElement(Text, { style: styles.footerText }, `Report ID: ${shortCode}`),
        React.createElement(
          Text,
          { style: styles.footerText },
          `Generated: ${formatDate(new Date().toISOString())}`
        ),
        React.createElement(Text, { style: styles.footerText }, "Powered by Halaty")
      )
    )
  );
}

/**
 * Public API route to download share as PDF.
 * No authentication required.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  // Per-IP rate limit before resolving the token (enumeration defense).
  const limited = await enforceShareLookupRateLimit(request);
  if (limited) return limited;

  try {
    const supabase = await createAdminClient();

    // Find share by token or short code
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, prefer-const
    let { data: share, error: shareError } = await (supabase as any)
      .from("shares")
      .select(`
        id,
        status,
        requires_password,
        password_hash,
        expires_at,
        short_code,
        case_study:case_studies(
          id,
          title,
          description,
          created_at,
          profile_visibility,
          profile:profiles(
            first_name,
            last_name,
            date_of_birth,
            gender,
            blood_type,
            allergies
          )
        )
      `)
      .eq("share_token", token)
      .single();

    if (shareError || !share) {
      // Try short code
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: shareByCode, error: codeError } = await (supabase as any)
        .from("shares")
        .select(`
          id,
          status,
          requires_password,
          password_hash,
          expires_at,
          short_code,
          case_study:case_studies(
            id,
            title,
            description,
            created_at,
            profile_visibility,
            profile:profiles(
              first_name,
              last_name,
              date_of_birth,
              gender,
              blood_type,
              allergies
            )
          )
        `)
        .eq("short_code", token)
        .single();

      if (codeError || !shareByCode) {
        return NextResponse.json({ error: "Share not found" }, { status: 404 });
      }
      share = shareByCode;
    }

    // Check share status
    if (share.status === "revoked") {
      return NextResponse.json({ error: "Share revoked" }, { status: 410 });
    }

    if (share.expires_at && new Date(share.expires_at) < new Date()) {
      return NextResponse.json({ error: "Share expired" }, { status: 410 });
    }

    // Over-limit case-study gate.
    {
      const eligibility = await checkCaseStudyShareEligibility(share.case_study.id);
      if (!eligibility.eligible) {
        await revokeShareById(share.id);
        return NextResponse.json(
          { error: "This share is no longer available", code: "OVERLIMIT" },
          { status: 410 },
        );
      }
    }

    // Verify password if share is password-protected
    if (share.requires_password && share.password_hash) {
      // Rate limit: 10 attempts per 15 minutes per token
      const { allowed } = checkRateLimit(`share-pw:${token}`, { max: 10, windowSec: 900 });
      if (!allowed) {
        return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
      }

      // Header only — never accept the share password via query string, which
      // would leak the PHI gate's secret into access logs, Referer, and history.
      const password = request.headers.get("X-Share-Password");
      if (!password) {
        return NextResponse.json(
          { error: "Password required to download this report" },
          { status: 401 }
        );
      }
      const isValid = await bcrypt.compare(password, share.password_hash);
      if (!isValid) {
        return NextResponse.json({ error: "Invalid password" }, { status: 401 });
      }
    }

    // Apply the share's profile-visibility settings so the PDF can't expose
    // profile fields the owner chose to hide (mirrors the on-page viewer).
    share.case_study.profile = applyProfileVisibility(
      share.case_study.profile,
      share.case_study.profile_visibility
    );

    // Get case study items
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: items, error: itemsError } = await (supabase as any)
      .from("case_study_items")
      .select(`
        include_ai_summary,
        document:documents(
          id,
          title,
          file_format,
          document_date,
          hospital_name,
          doctor_name,
          ai_summary
        ),
        imaging_study:imaging_studies(
          id,
          title,
          modality,
          study_date,
          body_part,
          ai_summary
        ),
        medication:medications(
          id,
          name,
          dosage_amount,
          dosage_unit,
          frequency_count,
          frequency_unit,
          is_active,
          instructions,
          prescribed_by
        )
      `)
      .eq("case_study_id", share.case_study.id)
      .order("display_order", { ascending: true });

    if (itemsError) {
      console.error("Error fetching items:", itemsError);
    }

    // Generate PDF
    const pdfBuffer = await renderToBuffer(
      MedicalReportPDF({
        caseStudy: share.case_study,
        items: items || [],
        shortCode: share.short_code,
      })
    );

    // Convert Buffer to Uint8Array for NextResponse
    const uint8Array = new Uint8Array(pdfBuffer);

    // Return PDF — sanitize short_code to prevent header injection
    const safeCode = (share.short_code as string).replace(/[^a-zA-Z0-9._-]/g, '_');
    const filename = `medical-report-${safeCode}.pdf`;

    return new NextResponse(uint8Array, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("Error generating PDF:", error);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}
