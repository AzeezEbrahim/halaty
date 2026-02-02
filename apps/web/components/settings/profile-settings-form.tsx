"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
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
import type { Tables } from "@workspace/supabase/types";
import { BLOOD_TYPE_OPTIONS, GENDER_OPTIONS } from "@/lib/constants/profile";

type Profile = Tables<"profiles">;

interface ProfileSettingsFormProps {
  profile: Profile;
}

const bloodTypes = BLOOD_TYPE_OPTIONS.map((value) => ({ value, label: value }));

export function ProfileSettingsForm({ profile }: ProfileSettingsFormProps) {
  const updateProfileWithId = updateProfile.bind(null, profile.id);

  const [state, formAction, isPending] = useActionState(updateProfileWithId, null);

  // Show toast on state change
  React.useEffect(() => {
    if (state?.success) {
      toast.success("Profile settings updated");
    } else if (state && !state.success && state.error?._form) {
      toast.error(state.error._form[0]);
    }
  }, [state]);

  return (
    <form action={formAction} className="space-y-4">
      {/* Personal & Physical Info - Combined Card */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle>Personal Information</CardTitle>
          <CardDescription>
            Basic details and physical measurements
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Row 1: Name */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="firstName">First Name</Label>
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
              <Label htmlFor="lastName">Last Name</Label>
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
              <Label htmlFor="dateOfBirth">Date of Birth</Label>
              <Input
                id="dateOfBirth"
                name="dateOfBirth"
                type="date"
                defaultValue={profile.date_of_birth ?? ""}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gender">Gender</Label>
              <Select name="gender" defaultValue={profile.gender}>
                <SelectTrigger id="gender">
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  {GENDER_OPTIONS.map((gender) => (
                    <SelectItem key={gender.value} value={gender.value}>
                      {gender.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bloodType">Blood Type</Label>
              <Select name="bloodType" defaultValue={profile.blood_type ?? ""}>
                <SelectTrigger id="bloodType">
                  <SelectValue placeholder="Select" />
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
              <Label htmlFor="heightCm">Height (cm)</Label>
              <Input
                id="heightCm"
                name="heightCm"
                type="number"
                min="0"
                max="300"
                defaultValue={profile.height_cm ?? ""}
                placeholder="e.g., 170"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weightKg">Weight (kg)</Label>
              <Input
                id="weightKg"
                name="weightKg"
                type="number"
                min="0"
                max="500"
                step="0.1"
                defaultValue={profile.weight_kg ?? ""}
                placeholder="e.g., 70"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Medical Information */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle>Medical Information</CardTitle>
          <CardDescription>
            Allergies, conditions, and important notes
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="allergies">Allergies</Label>
              <Input
                id="allergies"
                name="allergies"
                defaultValue={profile.allergies?.join(", ") ?? ""}
                placeholder="e.g., Penicillin, Peanuts"
              />
              <p className="text-xs text-muted-foreground">
                Separate with commas
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="chronicConditions">Chronic Conditions</Label>
              <Input
                id="chronicConditions"
                name="chronicConditions"
                defaultValue={profile.chronic_conditions?.join(", ") ?? ""}
                placeholder="e.g., Diabetes, Asthma"
              />
              <p className="text-xs text-muted-foreground">
                Separate with commas
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="importantNotes">Important Notes</Label>
            <Textarea
              id="importantNotes"
              name="importantNotes"
              defaultValue={profile.important_notes}
              placeholder="Any other important medical information..."
              rows={3}
            />
          </div>
        </CardContent>
      </Card>

      {/* Submit */}
      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving..." : "Save Changes"}
        </Button>
      </div>
    </form>
  );
}
