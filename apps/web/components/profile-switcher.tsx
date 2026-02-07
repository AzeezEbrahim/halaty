'use client';

import { useTransition } from 'react';
import {
  IconCheck,
  IconChevronDown,
  IconPlus,
  IconUsers,
  IconSwitchHorizontal,
} from '@tabler/icons-react';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  AvatarBadge,
  AvatarGroup,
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
import { getAvatarUrl, getInitials as getInitialsUtil } from '@/lib/utils/avatar';
import { useLocale } from '@/components/providers/locale-provider';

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
  const { t } = useLocale();

  const handleSwitchProfile = (profileId: string) => {
    if (profileId === activeProfile?.id) return;

    startTransition(async () => {
      await switchProfile(profileId);
    });
  };

  const getInitials = (profile: Profile) => {
    return getInitialsUtil(profile.first_name, profile.last_name) || 'P';
  };

  const getProfileAvatar = (profile: Profile) => {
    return getAvatarUrl(profile.avatar_url, profile.id);
  };

  const getProfileName = (profile: Profile) => {
    if (profile.last_name) {
      return `${profile.first_name} ${profile.last_name}`;
    }
    return profile.first_name;
  };

  const getRelationshipLabel = (profile: Profile) => {
    // Owner profiles show "You" regardless of relationship
    if (profile.profile_type === 'owner') {
      return t('profileSwitcher.relationships.you');
    }
    const relationshipKey = profile.relationship as 'self' | 'spouse' | 'child' | 'parent' | 'sibling' | 'other';
    if (relationshipKey === 'self') {
      return t('profileSwitcher.relationships.you');
    }
    return t(`profileSwitcher.relationships.${relationshipKey}`) || profile.relationship;
  };

  // Show up to 3 avatars in the group, plus count for more
  const visibleProfiles = profiles.slice(0, 3);
  const remainingCount = profiles.length - 3;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="flex h-10 items-center gap-2 sm:gap-3 px-2 sm:px-3 py-1.5"
          disabled={isPending}
        >
          {/* Avatar Group showing family members — hidden on mobile, show only active avatar */}
          <AvatarGroup className="hidden sm:flex">
            {visibleProfiles.map((profile) => (
              <Avatar key={profile.id} size="sm">
                <AvatarImage src={getProfileAvatar(profile)} alt={getProfileName(profile)} />
                <AvatarFallback>{getInitials(profile)}</AvatarFallback>
                {profile.id === activeProfile?.id && (
                  <AvatarBadge className="bg-green-600 dark:bg-green-800" />
                )}
              </Avatar>
            ))}
            {remainingCount > 0 && (
              <Avatar size="sm">
                <AvatarFallback>+{remainingCount}</AvatarFallback>
              </Avatar>
            )}
          </AvatarGroup>
          {/* Mobile: show only active avatar */}
          {activeProfile && (
            <Avatar size="sm" className="sm:hidden">
              <AvatarImage src={getProfileAvatar(activeProfile)} alt={getProfileName(activeProfile)} />
              <AvatarFallback>{getInitials(activeProfile)}</AvatarFallback>
            </Avatar>
          )}
          <div className="flex items-center gap-1.5 text-sm">
            <IconSwitchHorizontal className="h-4 w-4 text-muted-foreground" />
            <span className="font-medium hidden sm:inline">
              {activeProfile ? activeProfile.first_name : t('profileSwitcher.switch')}
            </span>
          </div>
          <IconChevronDown className="h-4 w-4 opacity-50 shrink-0" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel className="flex items-center gap-2">
          <IconUsers className="h-4 w-4" />
          {t('profileSwitcher.switchProfile')}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {profiles.map((profile) => (
          <DropdownMenuItem
            key={profile.id}
            onClick={() => handleSwitchProfile(profile.id)}
            disabled={isPending}
            className="flex items-center gap-2"
          >
            <Avatar size="sm">
              <AvatarImage src={getProfileAvatar(profile)} alt={getProfileName(profile)} />
              <AvatarFallback>
                {getInitials(profile)}
              </AvatarFallback>
              {profile.id === activeProfile?.id && (
                <AvatarBadge className="bg-green-600 dark:bg-green-800" />
              )}
            </Avatar>
            <div className="flex flex-1 flex-col">
              <span className="text-sm">{getProfileName(profile)}</span>
              <span className="text-muted-foreground text-xs">
                {getRelationshipLabel(profile)}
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
              <IconPlus className="me-2 h-4 w-4" />
              {t('profileSwitcher.addFamilyMember')}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
