"use client";

import * as React from "react";
import { IconAlertTriangle, IconUser } from "@tabler/icons-react";

interface PatientProfile {
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  bloodType: string | null;
  allergies: string[] | null;
  avatarUrl: string | null;
}

interface PatientInfoCardProps {
  profile: PatientProfile | null;
  patientDisplayName: string | null;
  chiefComplaint: string | null;
  historySummary: string | null;
}

export function PatientInfoCard({
  profile,
  patientDisplayName,
  chiefComplaint,
  historySummary,
}: PatientInfoCardProps) {
  // Calculate age from DOB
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

  // Format date
  function formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }

  // Get patient name
  const patientName =
    patientDisplayName ||
    (profile
      ? `${profile.firstName || ""} ${profile.lastName || ""}`.trim()
      : null) ||
    "Unknown Patient";

  // Parse allergies if present (allergies is stored as TEXT[] array)
  const allergiesList = profile?.allergies
    ? (Array.isArray(profile.allergies)
        ? profile.allergies
        : String(profile.allergies).split(",").map((a) => a.trim())
      ).filter(Boolean)
    : [];

  return (
    <section className="rounded-lg border bg-card">
      <div className="p-6">
        <h2 className="text-lg font-semibold mb-4">Patient Information</h2>

        <div className="flex flex-col md:flex-row gap-6">
          {/* Avatar */}
          <div className="flex-shrink-0">
            {profile?.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={patientName}
                className="w-24 h-24 rounded-lg object-cover"
              />
            ) : (
              <div className="w-24 h-24 rounded-lg bg-muted flex items-center justify-center">
                <IconUser className="w-12 h-12 text-muted-foreground" />
              </div>
            )}
          </div>

          {/* Info Grid */}
          <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-4">
            {/* Name */}
            <div className="col-span-2">
              <p className="text-sm text-muted-foreground">Patient Name</p>
              <p className="font-medium text-lg">{patientName}</p>
            </div>

            {/* Age */}
            {profile?.dateOfBirth && (
              <div>
                <p className="text-sm text-muted-foreground">Age</p>
                <p className="font-medium">{calculateAge(profile.dateOfBirth)} years</p>
              </div>
            )}

            {/* Gender */}
            {profile?.gender && (
              <div>
                <p className="text-sm text-muted-foreground">Gender</p>
                <p className="font-medium capitalize">{profile.gender}</p>
              </div>
            )}

            {/* Date of Birth */}
            {profile?.dateOfBirth && (
              <div>
                <p className="text-sm text-muted-foreground">Date of Birth</p>
                <p className="font-medium">{formatDate(profile.dateOfBirth)}</p>
              </div>
            )}

            {/* Blood Type */}
            {profile?.bloodType && (
              <div>
                <p className="text-sm text-muted-foreground">Blood Type</p>
                <span className="inline-flex items-center px-2 py-1 rounded-md bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 font-medium text-sm">
                  {profile.bloodType}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Allergies Warning */}
        {allergiesList.length > 0 && (
          <div className="mt-4 p-4 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
            <div className="flex items-start gap-3">
              <IconAlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-amber-800 dark:text-amber-300">
                  Known Allergies
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {allergiesList.map((allergy, idx) => (
                    <span
                      key={idx}
                      className="inline-flex px-2 py-1 rounded-md bg-amber-100 dark:bg-amber-800/40 text-amber-800 dark:text-amber-200 text-sm font-medium"
                    >
                      {allergy}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Chief Complaint */}
        {chiefComplaint && (
          <div className="mt-4">
            <p className="text-sm text-muted-foreground mb-1">Chief Complaint</p>
            <p className="text-foreground">{chiefComplaint}</p>
          </div>
        )}

        {/* History Summary */}
        {historySummary && (
          <div className="mt-4">
            <p className="text-sm text-muted-foreground mb-1">Medical History Summary</p>
            <p className="text-foreground whitespace-pre-wrap">{historySummary}</p>
          </div>
        )}
      </div>
    </section>
  );
}
