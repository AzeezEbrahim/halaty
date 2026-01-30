'use client';

import { useTransition } from 'react';
import {
  IconCheck,
  IconChevronDown,
  IconPlus,
  IconUser,
  IconUsers,
} from '@tabler/icons-react';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@workspace/ui/components/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@workspace/ui/components/dropdown-menu';
import { Button } from '@workspace/ui/components/button';
import { switchProfile } from '@/lib/actions/profile';
import type { Profile } from '@/lib/queries/profile';

interface ProfileSwitcherProps {
  profiles: Profile[];
  activeProfile: Profile | null;
  canAddProfile: boolean;
  onAddProfile?: () => void;
}

export function ProfileSwitcher({
  profiles,
  activeProfile,
  canAddProfile,
  onAddProfile,
}: ProfileSwitcherProps) {
  const [isPending, startTransition] = useTransition();

  const handleSwitchProfile = (profileId: string) => {
    if (profileId === activeProfile?.id) return;

    startTransition(async () => {
      await switchProfile(profileId);
    });
  };

  const getInitials = (profile: Profile) => {
    const first = profile.first_name?.[0] ?? '';
    const last = profile.last_name?.[0] ?? '';
    return (first + last).toUpperCase() || 'P';
  };

  const getProfileName = (profile: Profile) => {
    if (profile.last_name) {
      return `${profile.first_name} ${profile.last_name}`;
    }
    return profile.first_name;
  };

  const getRelationshipLabel = (relationship: string) => {
    const labels: Record<string, string> = {
      self: 'You',
      spouse: 'Spouse',
      child: 'Child',
      parent: 'Parent',
      sibling: 'Sibling',
      other: 'Family',
    };
    return labels[relationship] ?? relationship;
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="flex h-auto items-center gap-2 px-3 py-2"
          disabled={isPending}
        >
          <Avatar className="h-6 w-6">
            {activeProfile?.avatar_url ? (
              <AvatarImage
                src={activeProfile.avatar_url}
                alt={getProfileName(activeProfile)}
              />
            ) : null}
            <AvatarFallback
              className="text-xs"
              style={{
                backgroundColor: activeProfile?.avatar_color ?? undefined,
              }}
            >
              {activeProfile ? getInitials(activeProfile) : <IconUser className="h-3 w-3" />}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col items-start text-left">
            <span className="text-sm font-medium">
              {activeProfile ? getProfileName(activeProfile) : 'Select Profile'}
            </span>
            {activeProfile && (
              <span className="text-muted-foreground text-xs">
                {getRelationshipLabel(activeProfile.relationship)}
              </span>
            )}
          </div>
          <IconChevronDown className="ml-2 h-4 w-4 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel className="flex items-center gap-2">
          <IconUsers className="h-4 w-4" />
          Switch Profile
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {profiles.map((profile) => (
          <DropdownMenuItem
            key={profile.id}
            onClick={() => handleSwitchProfile(profile.id)}
            disabled={isPending}
            className="flex items-center gap-2"
          >
            <Avatar className="h-6 w-6">
              {profile.avatar_url ? (
                <AvatarImage src={profile.avatar_url} alt={getProfileName(profile)} />
              ) : null}
              <AvatarFallback
                className="text-xs"
                style={{ backgroundColor: profile.avatar_color ?? undefined }}
              >
                {getInitials(profile)}
              </AvatarFallback>
            </Avatar>
            <div className="flex flex-1 flex-col">
              <span className="text-sm">{getProfileName(profile)}</span>
              <span className="text-muted-foreground text-xs">
                {getRelationshipLabel(profile.relationship)}
              </span>
            </div>
            {profile.id === activeProfile?.id && (
              <IconCheck className="h-4 w-4 text-primary" />
            )}
          </DropdownMenuItem>
        ))}
        {canAddProfile && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onAddProfile} disabled={isPending}>
              <IconPlus className="mr-2 h-4 w-4" />
              Add Family Member
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
