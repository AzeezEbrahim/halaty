"use client";

import * as React from "react";
import {
  IconAlertTriangle,
  IconUser,
  IconNotes,
  IconHeartbeat,
  IconMail,
  IconPhone,
  IconFlame,
  IconPill,
  IconUsersGroup,
} from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { Separator } from "@workspace/ui/components/separator";
import { getAvatarUrl } from "@/lib/utils/avatar";

interface PatientProfile {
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
}

interface PatientInfoCardProps {
  profile: PatientProfile | null;
}

function toTelHref(phone: string): string {
  const normalized = phone.replace(/[^\d+]/g, "");
  return `tel:${normalized}`;
}

export function PatientInfoCard({ profile }: PatientInfoCardProps) {
  if (!profile) {
    return (
      <div className="rounded-lg border bg-card">
        <div className="p-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center">
              <IconUser className="w-8 h-8 text-muted-foreground" />
            </div>
            <p className="text-muted-foreground text-sm">No patient profile linked to this report.</p>
          </div>
        </div>
      </div>
    );
  }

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

  const patientName =
    `${profile.firstName || ""} ${profile.lastName || ""}`.trim() ||
    "Unknown Patient";

  const allergiesList = profile.allergies
    ? (Array.isArray(profile.allergies)
        ? profile.allergies
        : String(profile.allergies).split(",").map((a) => a.trim())
      ).filter(Boolean)
    : [];

  const chronicConditionsList = profile.chronicConditions
    ? (Array.isArray(profile.chronicConditions)
        ? profile.chronicConditions
        : String(profile.chronicConditions).split(",").map((c) => c.trim())
      ).filter(Boolean)
    : [];

  const familyChronicDiseasesList = profile.familyChronicDiseases
    ? (Array.isArray(profile.familyChronicDiseases)
        ? profile.familyChronicDiseases
        : String(profile.familyChronicDiseases).split(",").map((d) => d.trim())
      ).filter(Boolean)
    : [];

  const placeholder = "—";

  return (
    <div className="rounded-lg border bg-card overflow-hidden">
      {/* Header with avatar and name */}
      <div className="p-6 pb-4">
        <div className="flex items-start gap-5">
          {/* Avatar */}
          <img
            src={getAvatarUrl(profile.avatarUrl, patientName)}
            alt={patientName}
            className="w-20 h-20 rounded-full object-cover ring-2 ring-border shadow-sm shrink-0"
          />

          {/* Name + contact */}
          <div className="flex-1 min-w-0 pt-1">
            <h3 className="text-xl font-semibold tracking-tight">{patientName}</h3>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-sm text-muted-foreground">
              {profile.email && (
                <span className="flex items-center gap-1.5 break-all">
                  <IconMail className="w-3.5 h-3.5 shrink-0" />
                  {profile.email}
                </span>
              )}
              {profile.phone && (
                <a
                  href={toTelHref(profile.phone)}
                  className="flex items-center gap-1.5 underline-offset-4 transition-colors hover:text-foreground hover:underline"
                >
                  <IconPhone className="w-3.5 h-3.5" />
                  {profile.phone}
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      <Separator />

      {/* Info grid — always show all fields */}
      <div className="p-6 pt-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-x-6 gap-y-4">
          <InfoField
            label="Age"
            value={profile.dateOfBirth ? `${calculateAge(profile.dateOfBirth)} years` : placeholder}
          />
          <InfoField
            label="Gender"
            value={profile.gender ? <span className="capitalize">{profile.gender}</span> : placeholder}
          />
          <InfoField
            label="Date of Birth"
            value={profile.dateOfBirth ? formatDate(profile.dateOfBirth) : placeholder}
          />
          <InfoField
            label="Blood Type"
            value={
              profile.bloodType ? (
                <Badge variant="destructive" className="font-semibold text-xs px-2 py-0.5">
                  {profile.bloodType}
                </Badge>
              ) : (
                placeholder
              )
            }
          />
          <InfoField
            label="Height / Weight"
            value={
              profile.heightCm || profile.weightKg
                ? `${profile.heightCm ? `${profile.heightCm} cm` : placeholder} / ${profile.weightKg ? `${profile.weightKg} kg` : placeholder}`
                : placeholder
            }
          />
          <InfoField
            label="Smoker"
            value={
              profile.isSmoker != null ? (
                <Badge
                  variant={profile.isSmoker ? "destructive" : "secondary"}
                  className="text-xs px-2 py-0.5"
                >
                  {profile.isSmoker ? "Yes" : "No"}
                </Badge>
              ) : (
                placeholder
              )
            }
          />
          <InfoField
            label="Nicotine (DZRT)"
            value={
              profile.isNicotineUser != null ? (
                <Badge
                  variant={profile.isNicotineUser ? "destructive" : "secondary"}
                  className="text-xs px-2 py-0.5"
                >
                  {profile.isNicotineUser ? "Yes" : "No"}
                </Badge>
              ) : (
                placeholder
              )
            }
          />
        </div>
      </div>

      {/* Allergies, Chronic Conditions, Family Chronic Diseases */}
      {(allergiesList.length > 0 || chronicConditionsList.length > 0 || familyChronicDiseasesList.length > 0) && (
        <>
          <Separator />
          <div className="p-6 py-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Known Allergies */}
              <div className="flex items-start gap-3">
                <div className="shrink-0 mt-0.5 flex items-center justify-center w-7 h-7 rounded-md bg-amber-500/10">
                  <IconAlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium mb-2">Known Allergies</p>
                  <div className="flex flex-wrap gap-1.5">
                    {allergiesList.length > 0 ? (
                      allergiesList.map((allergy, idx) => (
                        <Badge
                          key={idx}
                          variant="outline"
                          className="border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30"
                        >
                          {allergy}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-sm text-muted-foreground">{placeholder}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Chronic Conditions */}
              <div className="flex items-start gap-3">
                <div className="shrink-0 mt-0.5 flex items-center justify-center w-7 h-7 rounded-md bg-blue-500/10">
                  <IconHeartbeat className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium mb-2">Chronic Conditions</p>
                  <div className="flex flex-wrap gap-1.5">
                    {chronicConditionsList.length > 0 ? (
                      chronicConditionsList.map((condition, idx) => (
                        <Badge
                          key={idx}
                          variant="outline"
                          className="border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/30"
                        >
                          {condition}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-sm text-muted-foreground">{placeholder}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Family Chronic Diseases */}
              <div className="flex items-start gap-3">
                <div className="shrink-0 mt-0.5 flex items-center justify-center w-7 h-7 rounded-md bg-purple-500/10">
                  <IconUsersGroup className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium mb-2">Family Chronic Diseases</p>
                  <div className="flex flex-wrap gap-1.5">
                    {familyChronicDiseasesList.length > 0 ? (
                      familyChronicDiseasesList.map((disease, idx) => (
                        <Badge
                          key={idx}
                          variant="outline"
                          className="border-purple-300 dark:border-purple-700 text-purple-800 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/30"
                        >
                          {disease}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-sm text-muted-foreground">{placeholder}</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Important Notes */}
      {profile.importantNotes && (
        <>
          <Separator />
          <div className="p-6 py-4">
            <div className="flex items-start gap-3">
              <div className="shrink-0 mt-0.5 flex items-center justify-center w-7 h-7 rounded-md bg-muted">
                <IconNotes className="w-4 h-4 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium mb-1">Important Notes</p>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                  {profile.importantNotes}
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function InfoField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
      <p className="text-sm font-medium">{value}</p>
    </div>
  );
}
