"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { IconUsers, IconPlus, IconDeviceFloppy } from "@tabler/icons-react";
import { Switch } from "@workspace/ui/components/switch";
import { useLocale } from "@/components/providers/locale-provider";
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
import {
  RELATIONSHIP_OPTIONS,
  GENDER_OPTIONS,
  BLOOD_TYPE_OPTIONS,
  DEFAULT_AVATAR_COLOR,
} from "@/lib/constants/profile";

type ProfileType = Profile | ProfileWithStats;

interface ProfileDialogProps {
  userId: string;
  profile?: ProfileType | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const RELATIONSHIPS = RELATIONSHIP_OPTIONS.filter((rel) => rel.value !== "self");
const GENDERS = GENDER_OPTIONS;
const BLOOD_TYPES = BLOOD_TYPE_OPTIONS.map((value) => ({ value, label: value }));

function formatDateForInput(dateString: string | null): string {
  if (!dateString) return "";
  return dateString.split("T")[0] ?? "";
}

export function ProfileDialog({
  userId,
  profile,
  open,
  onOpenChange,
}: ProfileDialogProps) {
  const { t } = useLocale();
  const isEditing = !!profile;
  const isOwnerProfile = profile?.profile_type === "owner";
  const [selectedAvatarUrl, setSelectedAvatarUrl] = React.useState<string | null>(null);
  const [avatarColor, setAvatarColor] = React.useState(profile?.avatar_color ?? DEFAULT_AVATAR_COLOR);
  const [firstName, setFirstName] = React.useState(profile?.first_name ?? "");
  const [lastName, setLastName] = React.useState(profile?.last_name ?? "");
  const [dateOfBirth, setDateOfBirth] = React.useState(formatDateForInput(profile?.date_of_birth ?? null));
  const [gender, setGender] = React.useState(profile?.gender ?? "");
  const [isSmoker, setIsSmoker] = React.useState(profile?.is_smoker ?? false);
  const [isNicotineUser, setIsNicotineUser] = React.useState(profile?.is_nicotine_user ?? false);
  const [pendingAvatarBlob, setPendingAvatarBlob] = React.useState<Blob | null>(null);
  const [validationErrors, setValidationErrors] = React.useState<Record<string, string>>({});

  // Update local state when profile changes
  React.useEffect(() => {
    if (profile) {
      setSelectedAvatarUrl(null);
      setAvatarColor(profile.avatar_color ?? DEFAULT_AVATAR_COLOR);
      setFirstName(profile.first_name ?? "");
      setLastName(profile.last_name ?? "");
      setDateOfBirth(formatDateForInput(profile.date_of_birth ?? null));
      setGender(profile.gender ?? "");
      setIsSmoker(profile.is_smoker ?? false);
      setIsNicotineUser(profile.is_nicotine_user ?? false);
      setPendingAvatarBlob(null);
      setValidationErrors({});
    } else {
      setSelectedAvatarUrl(null);
      setAvatarColor(DEFAULT_AVATAR_COLOR);
      setFirstName("");
      setLastName("");
      setDateOfBirth("");
      setGender("");
      setIsSmoker(false);
      setIsNicotineUser(false);
      setPendingAvatarBlob(null);
      setValidationErrors({});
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
      toast.success(isEditing ? t("profileDialog.updateSuccess") : t("profileDialog.createSuccess"));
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

  const handleAvatarSelect = (blob: Blob | null) => {
    setPendingAvatarBlob(blob);
  };

  const handleSubmitClick = () => {
    const errors: Record<string, string> = {};
    if (!dateOfBirth) {
      errors.dateOfBirth = t("profileDialog.dateOfBirthRequired") || "Date of birth is required";
    }
    if (!gender) {
      errors.gender = t("profileDialog.genderRequired") || "Gender is required";
    }
    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      return;
    }
    setValidationErrors({});
    formRef.current?.requestSubmit();
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-lg w-full p-0 flex flex-col h-full overflow-hidden">
        <SheetHeader className="px-6 pt-6 pb-4 border-b bg-muted/30 flex-shrink-0">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <div className="flex items-center justify-center h-9 w-9 rounded-full bg-primary/10">
              <IconUsers className="h-5 w-5 text-primary" />
            </div>
            {isEditing ? t("profileDialog.editTitle") : t("profileDialog.addTitle")}
          </SheetTitle>
          <SheetDescription>
            {isEditing
              ? t("profileDialog.editDescription")
              : t("profileDialog.addDescription")}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto">
          <form ref={formRef} action={formAction} className="px-6 py-5 space-y-5">
            {/* Hidden user ID for create */}
            {!isEditing && <input type="hidden" name="userId" value={userId} />}

            {/* Avatar Section */}
            <div className="space-y-4">
              <h4 className="text-sm font-medium text-foreground">{t("profileDialog.profilePhoto")}</h4>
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
              <h4 className="text-sm font-medium text-foreground mb-4">{t("profileDialog.basicInfo")}</h4>

              {/* Name Fields */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="firstName">
                    {t("profileDialog.firstName")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="firstName"
                    name="firstName"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder={t("profileDialog.firstNamePlaceholder")}
                    required
                  />
                  {state && !state.success && state.error?.firstName && (
                    <p className="text-sm text-destructive">{state.error.firstName[0]}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastName">
                    {t("profileDialog.lastName")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="lastName"
                    name="lastName"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder={t("profileDialog.lastNamePlaceholder")}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Relationship + Date of Birth */}
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Relationship - show for non-owner profiles */}
              {!isOwnerProfile && (
                <div className="space-y-2">
                  <Label htmlFor="relationship">{t("profileDialog.relationship")}</Label>
                  <Select name="relationship" defaultValue={profile?.relationship ?? "other"}>
                    <SelectTrigger>
                      <SelectValue placeholder={t("profileDialog.selectRelationship")} />
                    </SelectTrigger>
                    <SelectContent>
                      {RELATIONSHIPS.map((rel) => (
                        <SelectItem key={rel.value} value={rel.value}>
                          {t(`profileDialog.relationships.${rel.value}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="dateOfBirth">
                  {t("profileDialog.dateOfBirth")} <span className="text-destructive">*</span>
                </Label>
                <DatePicker
                  id="dateOfBirth"
                  name="dateOfBirth"
                  value={dateOfBirth}
                  onChange={(v) => { setDateOfBirth(v); setValidationErrors((e) => { const next = { ...e }; delete next.dateOfBirth; return next; }); }}
                  placeholder={t("profileDialog.selectDate")}
                />
                {validationErrors.dateOfBirth && (
                  <p className="text-sm text-destructive">{validationErrors.dateOfBirth}</p>
                )}
                {state && !state.success && state.error?.dateOfBirth && (
                  <p className="text-sm text-destructive">{state.error.dateOfBirth[0]}</p>
                )}
              </div>
            </div>

            {/* Gender + Blood Type */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="gender">
                  {t("profileDialog.gender")} <span className="text-destructive">*</span>
                </Label>
                <Select name="gender" value={gender} onValueChange={(v) => { setGender(v); setValidationErrors((e) => { const next = { ...e }; delete next.gender; return next; }); }}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("profileDialog.selectGender")} />
                  </SelectTrigger>
                  <SelectContent>
                    {GENDERS.map((g) => (
                      <SelectItem key={g.value} value={g.value}>
                        {t(`profileDialog.genders.${g.value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {validationErrors.gender && (
                  <p className="text-sm text-destructive">{validationErrors.gender}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="bloodType">{t("profileDialog.bloodType")}</Label>
                <Select name="bloodType" defaultValue={profile?.blood_type ?? ""}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("profileDialog.selectBloodType")} />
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
                <Label htmlFor="heightCm">
                  {t("profileDialog.heightCm")} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="heightCm"
                  name="heightCm"
                  type="number"
                  min={0}
                  max={300}
                  placeholder={t("profileDialog.heightPlaceholder")}
                  defaultValue={profile?.height_cm ?? ""}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="weightKg">
                  {t("profileDialog.weightKg")} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="weightKg"
                  name="weightKg"
                  type="number"
                  min={0}
                  max={500}
                  step={0.1}
                  placeholder={t("profileDialog.weightPlaceholder")}
                  defaultValue={profile?.weight_kg ?? ""}
                  required
                />
              </div>
            </div>

            {/* Medical Information */}
            <div className="border-t pt-5">
              <h4 className="text-sm font-medium text-foreground mb-4">{t("profileDialog.medicalInfo")}</h4>

              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="allergies">{t("profileDialog.allergies")}</Label>
                    <Textarea
                      id="allergies"
                      name="allergies"
                      placeholder={t("profileDialog.allergiesPlaceholder")}
                      defaultValue={profile?.allergies?.join(", ") ?? ""}
                      rows={2}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="chronicConditions">{t("profileDialog.chronicConditions")}</Label>
                    <Textarea
                      id="chronicConditions"
                      name="chronicConditions"
                      placeholder={t("profileDialog.chronicConditionsPlaceholder")}
                      defaultValue={profile?.chronic_conditions?.join(", ") ?? ""}
                      rows={2}
                    />
                  </div>
                </div>

                {/* Lifestyle Toggles */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-lg border p-3">
                    <Label htmlFor="isSmoker" className="cursor-pointer">{t("profileDialog.isSmoker")}</Label>
                    <Switch
                      id="isSmoker"
                      checked={isSmoker}
                      onCheckedChange={setIsSmoker}
                    />
                    <input type="hidden" name="isSmoker" value={isSmoker ? "on" : "off"} />
                  </div>
                  <div className="flex items-center justify-between rounded-lg border p-3">
                    <Label htmlFor="isNicotineUser" className="cursor-pointer">{t("profileDialog.isNicotineUser")}</Label>
                    <Switch
                      id="isNicotineUser"
                      checked={isNicotineUser}
                      onCheckedChange={setIsNicotineUser}
                    />
                    <input type="hidden" name="isNicotineUser" value={isNicotineUser ? "on" : "off"} />
                  </div>
                </div>

                {/* Family Chronic Diseases */}
                <div className="space-y-2">
                  <Label htmlFor="familyChronicDiseases">{t("profileDialog.familyChronicDiseases")}</Label>
                  <Textarea
                    id="familyChronicDiseases"
                    name="familyChronicDiseases"
                    placeholder={t("profileDialog.familyChronicDiseasesPlaceholder")}
                    defaultValue={profile?.family_chronic_diseases?.join(", ") ?? ""}
                    rows={2}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="importantNotes">{t("profileDialog.importantNotes")}</Label>
                  <Textarea
                    id="importantNotes"
                    name="importantNotes"
                    placeholder={t("profileDialog.importantNotesPlaceholder")}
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
              {t("profileDialog.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="flex-1 sm:flex-none"
              onClick={handleSubmitClick}
            >
              {isPending ? (
                t("profileDialog.saving")
              ) : isEditing ? (
                <>
                  <IconDeviceFloppy className="me-2 h-4 w-4" />
                  {t("profileDialog.saveChanges")}
                </>
              ) : (
                <>
                  <IconPlus className="me-2 h-4 w-4" />
                  {t("profileDialog.addProfile")}
                </>
              )}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
