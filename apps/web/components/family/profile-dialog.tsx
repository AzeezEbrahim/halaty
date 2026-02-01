"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { IconUsers, IconPlus, IconDeviceFloppy } from "@tabler/icons-react";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/sheet";
import { AvatarPicker } from "./avatar-picker";
import { AvatarUploadNew } from "./avatar-upload-new";
import { ColorPicker } from "./color-picker";
import { createProfile, updateProfile, uploadAvatar } from "@/lib/actions/profile";
import type { Profile, ProfileWithStats } from "@/lib/queries/profile";

type ProfileType = Profile | ProfileWithStats;

interface ProfileDialogProps {
  userId: string;
  profile?: ProfileType | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const RELATIONSHIPS = [
  { value: "spouse", label: "Spouse" },
  { value: "child", label: "Child" },
  { value: "parent", label: "Parent" },
  { value: "sibling", label: "Sibling" },
  { value: "other", label: "Other" },
];

const GENDERS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

const BLOOD_TYPES = [
  { value: "A+", label: "A+" },
  { value: "A-", label: "A-" },
  { value: "B+", label: "B+" },
  { value: "B-", label: "B-" },
  { value: "AB+", label: "AB+" },
  { value: "AB-", label: "AB-" },
  { value: "O+", label: "O+" },
  { value: "O-", label: "O-" },
];

export function ProfileDialog({
  userId,
  profile,
  open,
  onOpenChange,
}: ProfileDialogProps) {
  const isEditing = !!profile;
  const isOwnerProfile = profile?.profile_type === "owner";
  const [selectedAvatarUrl, setSelectedAvatarUrl] = React.useState<string | null>(null);
  const [avatarColor, setAvatarColor] = React.useState(profile?.avatar_color ?? "#3b82f6");
  const [firstName, setFirstName] = React.useState(profile?.first_name ?? "");
  const [lastName, setLastName] = React.useState(profile?.last_name ?? "");
  const [pendingAvatarBlob, setPendingAvatarBlob] = React.useState<Blob | null>(null);

  // Update local state when profile changes
  React.useEffect(() => {
    if (profile) {
      setSelectedAvatarUrl(null);
      setAvatarColor(profile.avatar_color ?? "#3b82f6");
      setFirstName(profile.first_name ?? "");
      setLastName(profile.last_name ?? "");
      setPendingAvatarBlob(null);
    } else {
      setSelectedAvatarUrl(null);
      setAvatarColor("#3b82f6");
      setFirstName("");
      setLastName("");
      setPendingAvatarBlob(null);
    }
  }, [profile, open]);

  // Create action
  const createAction = React.useMemo(() => createProfile, []);

  // Update action with profile ID bound
  const updateAction = React.useMemo(() => {
    if (!profile) return createAction;
    return updateProfile.bind(null, profile.id);
  }, [profile, createAction]);

  const action = isEditing ? updateAction : createAction;
  const [state, formAction, isPending] = useActionState(action, null);

  // Track which state we've already processed to avoid duplicate toasts
  const processedStateRef = React.useRef<typeof state>(null);

  // Handle form submission result
  React.useEffect(() => {
    const handleSuccess = async () => {
      // Upload avatar if we have a pending blob
      const targetProfileId = isEditing ? profile?.id : (state?.success ? state.data?.profileId : undefined);
      if (pendingAvatarBlob && state?.success && targetProfileId) {
        try {
          const formData = new FormData();
          formData.append("avatar", pendingAvatarBlob, "avatar.jpg");
          await uploadAvatar(targetProfileId, formData);
        } catch (error) {
          console.error("Failed to upload avatar:", error);
          // Don't block the success - avatar can be uploaded later
        }
      }
      toast.success(isEditing ? "Profile updated successfully" : "Profile created successfully");
      onOpenChange(false);
    };

    // Only process if this is a new state we haven't handled yet
    if (state && state !== processedStateRef.current) {
      processedStateRef.current = state;
      if (state.success) {
        handleSuccess();
      } else if (!state.success && state.error?._form) {
        toast.error(state.error._form[0]);
      }
    }
  }, [state, isEditing, onOpenChange, pendingAvatarBlob, profile?.id]);

  // Reset form when dialog closes
  const formRef = React.useRef<HTMLFormElement>(null);
  React.useEffect(() => {
    if (!open && formRef.current) {
      formRef.current.reset();
    }
  }, [open]);

  const formatDateForInput = (dateString: string | null): string => {
    if (!dateString) return "";
    return dateString.split("T")[0] ?? "";
  };

  const handleAvatarSelect = (blob: Blob | null) => {
    setPendingAvatarBlob(blob);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-lg w-full p-0 flex flex-col h-full overflow-hidden">
        <SheetHeader className="px-6 pt-6 pb-4 border-b bg-muted/30 flex-shrink-0">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <div className="flex items-center justify-center h-9 w-9 rounded-full bg-primary/10">
              <IconUsers className="h-5 w-5 text-primary" />
            </div>
            {isEditing ? "Edit Profile" : "Add Family Member"}
          </SheetTitle>
          <SheetDescription>
            {isEditing
              ? "Update the profile details below."
              : "Create a new profile for a family member."}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto">
          <form ref={formRef} action={formAction} className="px-6 py-5 space-y-5">
            {/* Hidden user ID for create */}
            {!isEditing && <input type="hidden" name="userId" value={userId} />}

            {/* Avatar Section */}
            <div className="space-y-4">
              <h4 className="text-sm font-medium text-foreground">Profile Photo</h4>
              <div className="grid gap-4 sm:grid-cols-2">
                {/* Photo Upload */}
                <div>
                  <AvatarUploadNew
                    onImageSelect={handleAvatarSelect}
                    currentAvatarUrl={profile?.avatar_url}
                    profileId={profile?.id}
                    size="md"
                  />
                </div>

                {/* Color Picker */}
                <ColorPicker
                  value={avatarColor}
                  onChange={setAvatarColor}
                />
              </div>
            </div>

            {/* DiceBear Avatar Picker */}
            <AvatarPicker
              value={selectedAvatarUrl}
              name={`${firstName} ${lastName}`.trim()}
              onChange={setSelectedAvatarUrl}
              editMode={isEditing}
            />

            {/* Divider */}
            <div className="border-t pt-5">
              <h4 className="text-sm font-medium text-foreground mb-4">Basic Information</h4>

              {/* Name Fields */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="firstName">
                    First Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="firstName"
                    name="firstName"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    required
                  />
                  {state && !state.success && state.error?.firstName && (
                    <p className="text-sm text-destructive">{state.error.firstName[0]}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastName">Last Name</Label>
                  <Input
                    id="lastName"
                    name="lastName"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Last name"
                  />
                </div>
              </div>
            </div>

            {/* Relationship + Date of Birth */}
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Relationship - show for non-owner profiles */}
              {!isOwnerProfile && (
                <div className="space-y-2">
                  <Label htmlFor="relationship">Relationship</Label>
                  <Select name="relationship" defaultValue={profile?.relationship ?? "other"}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select relationship" />
                    </SelectTrigger>
                    <SelectContent>
                      {RELATIONSHIPS.map((rel) => (
                        <SelectItem key={rel.value} value={rel.value}>
                          {rel.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="dateOfBirth">Date of Birth</Label>
                <Input
                  id="dateOfBirth"
                  name="dateOfBirth"
                  type="date"
                  defaultValue={formatDateForInput(profile?.date_of_birth ?? null)}
                />
                {state && !state.success && state.error?.dateOfBirth && (
                  <p className="text-sm text-destructive">{state.error.dateOfBirth[0]}</p>
                )}
              </div>
            </div>

            {/* Gender + Blood Type */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="gender">Gender</Label>
                <Select name="gender" defaultValue={profile?.gender ?? ""}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    {GENDERS.map((g) => (
                      <SelectItem key={g.value} value={g.value}>
                        {g.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bloodType">Blood Type</Label>
                <Select name="bloodType" defaultValue={profile?.blood_type ?? ""}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select blood type" />
                  </SelectTrigger>
                  <SelectContent>
                    {BLOOD_TYPES.map((bt) => (
                      <SelectItem key={bt.value} value={bt.value}>
                        {bt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Height & Weight */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="heightCm">Height (cm)</Label>
                <Input
                  id="heightCm"
                  name="heightCm"
                  type="number"
                  min={0}
                  max={300}
                  placeholder="e.g., 170"
                  defaultValue={profile?.height_cm ?? ""}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="weightKg">Weight (kg)</Label>
                <Input
                  id="weightKg"
                  name="weightKg"
                  type="number"
                  min={0}
                  max={500}
                  step={0.1}
                  placeholder="e.g., 70"
                  defaultValue={profile?.weight_kg ?? ""}
                />
              </div>
            </div>

            {/* Medical Information */}
            <div className="border-t pt-5">
              <h4 className="text-sm font-medium text-foreground mb-4">Medical Information</h4>

              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="allergies">Allergies</Label>
                    <Textarea
                      id="allergies"
                      name="allergies"
                      placeholder="e.g., Penicillin, Peanuts"
                      defaultValue={profile?.allergies?.join(", ") ?? ""}
                      rows={2}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="chronicConditions">Chronic Conditions</Label>
                    <Textarea
                      id="chronicConditions"
                      name="chronicConditions"
                      placeholder="e.g., Diabetes, Hypertension"
                      defaultValue={profile?.chronic_conditions?.join(", ") ?? ""}
                      rows={2}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="importantNotes">Important Notes</Label>
                  <Textarea
                    id="importantNotes"
                    name="importantNotes"
                    placeholder="Any important medical notes"
                    defaultValue={profile?.important_notes ?? ""}
                    rows={2}
                  />
                </div>
              </div>
            </div>

            {/* Spacer for footer */}
            <div className="h-4" />
          </form>
        </div>

        <SheetFooter className="px-6 py-4 border-t bg-muted/30 flex-shrink-0">
          <div className="flex gap-3 w-full sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="flex-1 sm:flex-none"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="flex-1 sm:flex-none"
              onClick={() => formRef.current?.requestSubmit()}
            >
              {isPending ? (
                "Saving..."
              ) : isEditing ? (
                <>
                  <IconDeviceFloppy className="mr-2 h-4 w-4" />
                  Save Changes
                </>
              ) : (
                <>
                  <IconPlus className="mr-2 h-4 w-4" />
                  Add Profile
                </>
              )}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
