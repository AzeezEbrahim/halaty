"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { IconUsers, IconPlus, IconDeviceFloppy } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { AvatarPicker } from "./avatar-picker";
import { AvatarUpload } from "./avatar-upload";
import { createProfile, updateProfile } from "@/lib/actions/profile";
import type { Profile, ProfileWithStats } from "@/lib/queries/profile";

type ProfileType = Profile | ProfileWithStats;

interface ProfileDialogProps {
  userId: string;
  profile?: ProfileType | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const RELATIONSHIPS = [
  { value: "self", label: "Self" },
  { value: "spouse", label: "Spouse" },
  { value: "child", label: "Child" },
  { value: "parent", label: "Parent" },
  { value: "sibling", label: "Sibling" },
  { value: "grandparent", label: "Grandparent" },
  { value: "grandchild", label: "Grandchild" },
  { value: "other", label: "Other" },
];

const GENDERS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

export function ProfileDialog({
  userId,
  profile,
  open,
  onOpenChange,
}: ProfileDialogProps) {
  const isEditing = !!profile;
  const [avatarColor, setAvatarColor] = React.useState(profile?.avatar_color ?? "#3b82f6");
  const [firstName, setFirstName] = React.useState(profile?.first_name ?? "");
  const [lastName, setLastName] = React.useState(profile?.last_name ?? "");

  // Update local state when profile changes
  React.useEffect(() => {
    if (profile) {
      setAvatarColor(profile.avatar_color ?? "#3b82f6");
      setFirstName(profile.first_name ?? "");
      setLastName(profile.last_name ?? "");
    } else {
      setAvatarColor("#3b82f6");
      setFirstName("");
      setLastName("");
    }
  }, [profile]);

  // Create action
  const createAction = React.useMemo(() => createProfile, []);

  // Update action with profile ID bound
  const updateAction = React.useMemo(() => {
    if (!profile) return createAction;
    return updateProfile.bind(null, profile.id);
  }, [profile, createAction]);

  const action = isEditing ? updateAction : createAction;
  const [state, formAction, isPending] = useActionState(action, null);

  // Handle form submission result
  React.useEffect(() => {
    if (state?.success) {
      toast.success(isEditing ? "Profile updated successfully" : "Profile created successfully");
      onOpenChange(false);
    } else if (state && !state.success && state.error?._form) {
      toast.error(state.error._form[0]);
    }
  }, [state, isEditing, onOpenChange]);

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

  // Get initials for preview
  const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || "?";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <IconUsers className="h-5 w-5" />
            {isEditing ? "Edit Profile" : "Add Family Member"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update the profile details below."
              : "Create a new profile for a family member."}
          </DialogDescription>
        </DialogHeader>

        <form ref={formRef} action={formAction} className="space-y-4">
          {/* Hidden user ID for create */}
          {!isEditing && <input type="hidden" name="userId" value={userId} />}

          {/* Avatar Section */}
          <div className="flex items-start gap-4">
            {isEditing && profile ? (
              <AvatarUpload
                profileId={profile.id}
                currentAvatarUrl={profile.avatar_url}
                avatarColor={avatarColor}
                initials={initials}
                size="md"
              />
            ) : (
              <AvatarPicker
                value={avatarColor}
                name={`${firstName} ${lastName}`.trim()}
                onChange={setAvatarColor}
              />
            )}
          </div>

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

          {/* Relationship (only for new profiles) */}
          {!isEditing && (
            <div className="space-y-2">
              <Label htmlFor="relationship">Relationship</Label>
              <Select name="relationship" defaultValue="other">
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

          {/* Date of Birth and Gender */}
          <div className="grid gap-4 sm:grid-cols-2">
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
            <div className="space-y-2">
              <Label htmlFor="gender">Gender</Label>
              <Select name="gender" defaultValue={profile?.gender ?? "prefer_not_to_say"}>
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
          </div>

          {/* Hidden avatar color input */}
          <input type="hidden" name="avatarColor" value={avatarColor} />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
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
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
