"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { DatePicker } from "@workspace/ui/components/date-picker";
import { Textarea } from "@workspace/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { updateProfile } from "@/lib/actions/profile";
import { useLocale } from "@/components/providers/locale-provider";
import type { Tables } from "@workspace/supabase/types";
import { BLOOD_TYPE_OPTIONS, GENDER_OPTIONS } from "@/lib/constants/profile";

type Profile = Tables<"profiles">;

interface ProfileSettingsFormProps {
  profile: Profile;
}

const bloodTypes = BLOOD_TYPE_OPTIONS.map((value) => ({ value, label: value }));

export function ProfileSettingsForm({ profile }: ProfileSettingsFormProps) {
  const { t } = useLocale();
  const updateProfileWithId = updateProfile.bind(null, profile.id);

  const [state, formAction, isPending] = useActionState(updateProfileWithId, null);
  const [dateOfBirth, setDateOfBirth] = React.useState(profile.date_of_birth ?? "");

  // Update date when profile changes
  React.useEffect(() => {
    setDateOfBirth(profile.date_of_birth ?? "");
  }, [profile.date_of_birth]);

  // Show toast on state change
  React.useEffect(() => {
    if (state?.success) {
      toast.success(t("profileForm.updateSuccess"));
    } else if (state && !state.success && state.error?._form) {
      toast.error(state.error._form[0]);
    }
  }, [state, t]);

  // Get translated gender options
  const getGenderLabel = (value: string) => {
    const key = `profileForm.genderOptions.${value}` as const;
    return t(key) || value;
  };

  return (
    <form action={formAction} className="space-y-4">
      {/* Personal & Physical Info - Combined Card */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle>{t("profileForm.personalInfo")}</CardTitle>
          <CardDescription>
            {t("profileForm.personalInfoDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Row 1: Name */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="firstName">{t("profileForm.firstName")}</Label>
              <Input
                id="firstName"
                name="firstName"
                defaultValue={profile.first_name}
                required
              />
              {state && !state.success && state.error?.firstName && (
                <p className="text-sm text-destructive">
                  {state.error.firstName[0]}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lastName">{t("profileForm.lastName")}</Label>
              <Input
                id="lastName"
                name="lastName"
                defaultValue={profile.last_name}
              />
            </div>
          </div>

          {/* Row 2: DOB, Gender, Blood Type */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="dateOfBirth">{t("profileForm.dateOfBirth")}</Label>
              <DatePicker
                id="dateOfBirth"
                name="dateOfBirth"
                value={dateOfBirth}
                onChange={setDateOfBirth}
                placeholder={t("profileForm.selectDate")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gender">{t("profileForm.gender")}</Label>
              <Select name="gender" defaultValue={profile.gender}>
                <SelectTrigger id="gender">
                  <SelectValue placeholder={t("profileForm.select")} />
                </SelectTrigger>
                <SelectContent>
                  {GENDER_OPTIONS.map((gender) => (
                    <SelectItem key={gender.value} value={gender.value}>
                      {getGenderLabel(gender.value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bloodType">{t("profileForm.bloodType")}</Label>
              <Select name="bloodType" defaultValue={profile.blood_type ?? ""}>
                <SelectTrigger id="bloodType">
                  <SelectValue placeholder={t("profileForm.select")} />
                </SelectTrigger>
                <SelectContent>
                  {bloodTypes.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Row 3: Height & Weight */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="heightCm">{t("profileForm.heightCm")}</Label>
              <Input
                id="heightCm"
                name="heightCm"
                type="number"
                min="0"
                max="300"
                defaultValue={profile.height_cm ?? ""}
                placeholder={t("profileForm.heightPlaceholder")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weightKg">{t("profileForm.weightKg")}</Label>
              <Input
                id="weightKg"
                name="weightKg"
                type="number"
                min="0"
                max="500"
                step="0.1"
                defaultValue={profile.weight_kg ?? ""}
                placeholder={t("profileForm.weightPlaceholder")}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Medical Information */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle>{t("profileForm.medicalInfo")}</CardTitle>
          <CardDescription>
            {t("profileForm.medicalInfoDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="allergies">{t("profileForm.allergies")}</Label>
              <Input
                id="allergies"
                name="allergies"
                defaultValue={profile.allergies?.join(", ") ?? ""}
                placeholder={t("profileForm.allergiesPlaceholder")}
              />
              <p className="text-xs text-muted-foreground">
                {t("profileForm.separateWithCommas")}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="chronicConditions">{t("profileForm.chronicConditions")}</Label>
              <Input
                id="chronicConditions"
                name="chronicConditions"
                defaultValue={profile.chronic_conditions?.join(", ") ?? ""}
                placeholder={t("profileForm.chronicConditionsPlaceholder")}
              />
              <p className="text-xs text-muted-foreground">
                {t("profileForm.separateWithCommas")}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="importantNotes">{t("profileForm.importantNotes")}</Label>
            <Textarea
              id="importantNotes"
              name="importantNotes"
              defaultValue={profile.important_notes}
              placeholder={t("profileForm.importantNotesPlaceholder")}
              rows={3}
            />
          </div>
        </CardContent>
      </Card>

      {/* Submit */}
      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? t("profileForm.saving") : t("profileForm.saveChanges")}
        </Button>
      </div>
    </form>
  );
}
