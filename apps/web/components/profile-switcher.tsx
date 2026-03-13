'use client';

import { useTransition } from 'react';
import {
  IconCheck,
  IconPlus,
  IconSwitchHorizontal,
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
    if (profile.profile_type === 'owner') {
      return t('profileSwitcher.relationships.you');
    }
    const relationshipKey = profile.relationship as 'self' | 'spouse' | 'child' | 'parent' | 'sibling' | 'other';
    if (relationshipKey === 'self') {
      return t('profileSwitcher.relationships.you');
    }
    return t(`profileSwitcher.relationships.${relationshipKey}`) || profile.relationship;
  };

  // Show up to 3 avatars inline, rest go in dropdown
  const visibleProfiles = profiles.slice(0, 3);

  return (
    <div id="tour-profile-switcher" className="flex items-center -space-x-2">
      {visibleProfiles.map((profile) => {
        const isActive = profile.id === activeProfile?.id;
        return (
          <button
            key={profile.id}
            type="button"
            onClick={() => handleSwitchProfile(profile.id)}
            disabled={isPending}
            className={`relative cursor-pointer disabled:opacity-50 ${isActive ? 'z-10' : ''}`}
            title={getProfileName(profile)}
          >
            <Avatar className="ring-background ring-2">
              <AvatarImage src={getProfileAvatar(profile)} alt={getProfileName(profile)} />
              <AvatarFallback className="text-xs">{getInitials(profile)}</AvatarFallback>
            </Avatar>
            {isActive && (
              <span className="border-background absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 bg-green-500" />
            )}
          </button>
        );
      })}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={isPending}
            className="bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground ring-background flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full ring-2 transition-colors disabled:opacity-50"
          >
            <IconPlus className="size-4" />
            <span className="sr-only">{t('profileSwitcher.switchProfile')}</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="flex items-center gap-2">
            <IconUsers className="h-4 w-4" />
            {t('profileSwitcher.switchProfile')}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {profiles.map((profile) => {
            const isActive = profile.id === activeProfile?.id;
            return (
              <DropdownMenuItem
                key={profile.id}
                onClick={() => handleSwitchProfile(profile.id)}
                disabled={isPending}
                className="flex cursor-pointer items-center gap-2"
              >
                <div className="relative">
                  <Avatar size="sm">
                    <AvatarImage src={getProfileAvatar(profile)} alt={getProfileName(profile)} />
                    <AvatarFallback className="text-xs">
                      {getInitials(profile)}
                    </AvatarFallback>
                  </Avatar>
                  {isActive && (
                    <span className="border-background absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 bg-green-500" />
                  )}
                </div>
                <div className="flex flex-1 flex-col">
                  <span className="text-sm">{getProfileName(profile)}</span>
                  <span className="text-muted-foreground text-xs">
                    {getRelationshipLabel(profile)}
                  </span>
                </div>
                {isActive ? (
                  <IconCheck className="h-4 w-4 text-primary" />
                ) : (
                  <IconSwitchHorizontal className="text-muted-foreground h-4 w-4" />
                )}
              </DropdownMenuItem>
            );
          })}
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
    </div>
  );
}
