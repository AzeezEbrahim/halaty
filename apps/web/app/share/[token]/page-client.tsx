"use client";

import * as React from "react";
import { PasswordForm } from "@/components/shares/public/password-form";
import { ShareExpired } from "@/components/shares/public/share-expired";
import { ShareRevoked } from "@/components/shares/public/share-revoked";
import { ShareNotFound } from "@/components/shares/public/share-not-found";
import { MedicalReport } from "@/components/shares/public/medical-report";
import { trackEvent } from "@/lib/analytics";

interface PublicShareData {
  id: string;
  requiresPassword: boolean;
  shortCode: string;
  caseStudy?: {
    id: string;
    title: string;
    description: string | null;
    createdAt: string;
    voiceNoteUrl: string | null;
    voiceNoteTitle: string | null;
    profile: {
      firstName: string | null;
      lastName: string | null;
      dateOfBirth: string | null;
      gender: string | null;
      bloodType: string | null;
      allergies: string[] | null;
      chronicConditions: string[] | null;
      heightCm: number | null;
      weightKg: number | null;
      importantNotes: string | null;
      isSmoker: boolean | null;
      isNicotineUser: boolean | null;
      familyChronicDiseases: string[] | null;
      avatarUrl: string | null;
      email: string | null;
      phone: string | null;
    } | null;
  };
  items?: Array<{
    id: string;
    displayOrder: number;
    contextNotes: string | null;
    includeAiSummary: boolean;
    includeExtractedData: boolean;
    linkedImagingItemId: string | null;
    document: {
      id: string;
      title: string;
      filePath: string | null;
      fileFormat: string;
      documentDate: string | null;
      hospitalName: string | null;
      doctorName: string | null;
      thumbnailPath: string | null;
    } | null;
    imagingStudy: {
      id: string;
      title: string;
      modality: string;
      studyDate: string | null;
      bodyPart: string | null;
      folderPath: string;
      studyInstanceUid: string;
      aiSummary: string | null;
    } | null;
    medication: {
      id: string;
      name: string;
      dosageAmount: number | null;
      dosageUnit: string | null;
      frequencyCount: number | null;
      frequencyUnit: string | null;
      isActive: boolean;
      instructions: string | null;
      prescribedBy: string | null;
      photoUrl: string | null;
      startDate: string | null;
      endDate: string | null;
    } | null;
  }>;
  extractedData?: {
    labResults: Array<{
      id: string; testName: string; value: number | null; unit: string | null;
      refMin: number | null; refMax: number | null; isAbnormal: boolean;
      date: string | null; documentId: string | null; documentTitle: string | null;
    }>;
    vitalSigns: Array<{
      id: string; vitalType: string; valuePrimary: number; valueSecondary: number | null;
      unit: string | null; date: string | null;
      documentId: string | null; documentTitle: string | null;
    }>;
    diagnoses: Array<{
      id: string; name: string; code: string | null; codeSystem: string | null;
      date: string | null; documentId: string | null; documentTitle: string | null;
    }>;
    medications: Array<{
      id: string; name: string; dosageAmount: number | null; dosageUnit: string | null;
      frequencyCount: number | null; frequencyUnit: string | null;
      date: string | null; documentId: string | null; documentTitle: string | null;
    }>;
    sources: Array<{
      entity_id: string;
      document_id: string;
      page_number: number | null;
      bounding_box: Record<string, unknown> | null;
    }>;
    // Rich shapes for the Trend Explorer — keys match
    // ProfileLabResult / ProfileVitalResult.
    labResultsTrend?: Array<{
      id: string;
      test_name: string;
      canonical_name: string | null;
      value: number;
      normalized_value: number | null;
      unit: string;
      canonical_unit: string | null;
      reference_min: number | null;
      reference_max: number | null;
      original_reference_min: number | null;
      original_reference_max: number | null;
      is_abnormal: boolean;
      mapping_method: string | null;
      test_date: string | null;
      document_id: string;
      document_title: string | null;
      document_date: string | null;
      needs_review: boolean | null;
      verified_by_user: boolean | null;
      ai_notes: string | null;
    }>;
    vitalSignsTrend?: Array<{
      id: string;
      vital_type: string;
      value_primary: number;
      value_secondary: number | null;
      unit: string;
      measurement_date: string | null;
      measurement_method: string | null;
      document_id: string;
      document_title: string | null;
      ai_notes: string | null;
    }>;
  };
}

type ShareStatus = "loading" | "not_found" | "expired" | "revoked" | "password_required" | "ready";

interface PublicSharePageClientProps {
  token: string;
}

export function PublicSharePageClient({ token }: PublicSharePageClientProps) {
  const [status, setStatus] = React.useState<ShareStatus>("loading");
  const [shareData, setShareData] = React.useState<PublicShareData | null>(null);
  const [passwordVerified, setPasswordVerified] = React.useState(false);
  const [sharePassword, setSharePassword] = React.useState<string | null>(null);

  // SessionStorage key for persisting password across page refreshes
  const pwStorageKey = `share-pw:${token}`;

  // Fetch share data (with optional password for password-protected shares)
  const fetchShareData = React.useCallback(async (password?: string) => {
    try {
      const headers: Record<string, string> = {};
      if (password) {
        headers["X-Share-Password"] = password;
      }

      const response = await fetch(`/api/share/${token}`, { headers });
      const data = await response.json();

      if (!response.ok) {
        if (response.status === 404) {
          setStatus("not_found");
          return false;
        }
        if (response.status === 410) {
          setStatus(data.status === "revoked" ? "revoked" : "expired");
          return false;
        }
        // Password was wrong or missing for protected share
        if (response.status === 401) {
          sessionStorage.removeItem(pwStorageKey);
          return false;
        }
        setStatus("not_found");
        return false;
      }

      setShareData(data);

      if (data.requiresPassword && !password) {
        // Needs password but none provided — check sessionStorage
        const savedPw = sessionStorage.getItem(pwStorageKey);
        if (savedPw) {
          // Re-verify with saved password
          return fetchShareData(savedPw);
        }
        setStatus("password_required");
        return false;
      }

      // Got full data
      setStatus("ready");
      if (password) {
        setPasswordVerified(true);
        setSharePassword(password);
      }
      logAccess();
      trackEvent("share_viewed", { has_password: data.requiresPassword });
      return true;
    } catch (error) {
      console.error("Error fetching share:", error);
      setStatus("not_found");
      return false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Initial fetch
  React.useEffect(() => {
    fetchShareData();
  }, [fetchShareData]);

  // Log access (fire and forget)
  async function logAccess() {
    try {
      await fetch(`/api/share/${token}/log-access`, {
        method: "POST",
      });
    } catch (error) {
      console.error("Error logging access:", error);
    }
  }

  // Handle password verification
  async function handlePasswordSubmit(password: string): Promise<boolean> {
    try {
      const response = await fetch(`/api/share/${token}/verify-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password }),
      });

      const data = await response.json();

      if (!response.ok || !data.valid) {
        return false;
      }

      // Persist password in sessionStorage so page refresh doesn't require re-entry
      sessionStorage.setItem(pwStorageKey, password);

      // Fetch full share data with the verified password
      const success = await fetchShareData(password);
      return success;
    } catch (error) {
      console.error("Error verifying password:", error);
      return false;
    }
  }

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          <p className="text-muted-foreground">Loading medical report...</p>
        </div>
      </div>
    );
  }

  if (status === "not_found") {
    return <ShareNotFound />;
  }

  if (status === "expired") {
    return <ShareExpired />;
  }

  if (status === "revoked") {
    return <ShareRevoked />;
  }

  if (status === "password_required") {
    return <PasswordForm onSubmit={handlePasswordSubmit} />;
  }

  if (status === "ready" && shareData?.caseStudy) {
    return (
      <MedicalReport
        caseStudy={shareData.caseStudy}
        items={shareData.items ?? []}
        shortCode={shareData.shortCode}
        sharePassword={sharePassword}
        extractedData={shareData.extractedData}
      />
    );
  }

  return <ShareNotFound />;
}
