'use client';

import { useActionState } from 'react';
import { Button } from '@workspace/ui/components/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@workspace/ui/components/sheet';
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldError,
  FieldDescription,
} from '@workspace/ui/components/field';
import { Input } from '@workspace/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@workspace/ui/components/select';
import { createProfile, updateProfile } from '@/lib/actions/profile';
import type { Profile } from '@/lib/queries/profile';

interface ProfileFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile?: Profile | null;
  mode: 'create' | 'edit';
}

const RELATIONSHIPS = [
  { value: 'self', label: 'Self (Owner)' },
  { value: 'spouse', label: 'Spouse' },
  { value: 'child', label: 'Child' },
  { value: 'parent', label: 'Parent' },
  { value: 'sibling', label: 'Sibling' },
  { value: 'other', label: 'Other' },
] as const;

const GENDERS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
] as const;

const AVATAR_COLORS = [
  '#EF4444', // red
  '#F97316', // orange
  '#F59E0B', // amber
  '#84CC16', // lime
  '#22C55E', // green
  '#14B8A6', // teal
  '#06B6D4', // cyan
  '#3B82F6', // blue
  '#6366F1', // indigo
  '#8B5CF6', // violet
  '#A855F7', // purple
  '#EC4899', // pink
];

export function ProfileForm({
  open,
  onOpenChange,
  profile,
  mode,
}: ProfileFormProps) {
  // Create bound action for update mode
  const boundUpdateProfile = profile
    ? updateProfile.bind(null, profile.id)
    : createProfile;

  const [state, formAction, isPending] = useActionState(
    mode === 'edit' ? boundUpdateProfile : createProfile,
    null
  );

  // Close dialog on success
  if (state?.success && open) {
    onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>
            {mode === 'create' ? 'Add Family Member' : 'Edit Profile'}
          </SheetTitle>
          <SheetDescription>
            {mode === 'create'
              ? 'Add a family member to manage their health records.'
              : 'Update profile information.'}
          </SheetDescription>
        </SheetHeader>

        <form action={formAction} className="flex-1 overflow-y-auto px-4">
          <FieldGroup className="gap-4">
            {state?.success === false && state.error?._form && (
              <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {state.error._form[0]}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="firstName">First Name</FieldLabel>
                <Input
                  id="firstName"
                  name="firstName"
                  defaultValue={profile?.first_name ?? ''}
                  required
                  disabled={isPending}
                />
                {state?.success === false && state.error?.firstName && (
                  <FieldError>{state.error.firstName[0]}</FieldError>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="lastName">Last Name</FieldLabel>
                <Input
                  id="lastName"
                  name="lastName"
                  defaultValue={profile?.last_name ?? ''}
                  disabled={isPending}
                />
                {state?.success === false && state.error?.lastName && (
                  <FieldError>{state.error.lastName[0]}</FieldError>
                )}
              </Field>
            </div>

            {mode === 'create' && (
              <Field>
                <FieldLabel htmlFor="relationship">Relationship</FieldLabel>
                <Select name="relationship" defaultValue="other" disabled={isPending}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select relationship" />
                  </SelectTrigger>
                  <SelectContent>
                    {RELATIONSHIPS.filter((r) => r.value !== 'self').map((rel) => (
                      <SelectItem key={rel.value} value={rel.value}>
                        {rel.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>
                  How is this person related to you?
                </FieldDescription>
              </Field>
            )}

            <Field>
              <FieldLabel htmlFor="dateOfBirth">Date of Birth</FieldLabel>
              <Input
                id="dateOfBirth"
                name="dateOfBirth"
                type="date"
                defaultValue={profile?.date_of_birth ?? ''}
                disabled={isPending}
              />
              {state?.success === false && state.error?.dateOfBirth && (
                <FieldError>{state.error.dateOfBirth[0]}</FieldError>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="gender">Gender</FieldLabel>
              <Select
                name="gender"
                defaultValue={profile?.gender ?? 'prefer_not_to_say'}
                disabled={isPending}
              >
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
            </Field>

            <Field>
              <FieldLabel>Avatar Color</FieldLabel>
              <div className="flex flex-wrap gap-2">
                {AVATAR_COLORS.map((color) => (
                  <label key={color} className="cursor-pointer">
                    <input
                      type="radio"
                      name="avatarColor"
                      value={color}
                      defaultChecked={profile?.avatar_color === color}
                      className="peer sr-only"
                      disabled={isPending}
                    />
                    <div
                      className="h-8 w-8 rounded-full ring-2 ring-transparent ring-offset-2 transition-all peer-checked:ring-primary peer-focus-visible:ring-primary"
                      style={{ backgroundColor: color }}
                    />
                  </label>
                ))}
              </div>
              <FieldDescription>
                Choose a color for the profile avatar.
              </FieldDescription>
            </Field>

            {/* Hidden fields for create mode */}
            {mode === 'create' && (
              <input type="hidden" name="profileType" value="dependent" />
            )}

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? mode === 'create'
                    ? 'Adding...'
                    : 'Saving...'
                  : mode === 'create'
                    ? 'Add Profile'
                    : 'Save Changes'}
              </Button>
            </div>
          </FieldGroup>
        </form>
      </SheetContent>
    </Sheet>
  );
}
