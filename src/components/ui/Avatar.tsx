'use client';

import Image from 'next/image';
import { AVATAR_COLORS, type Profile } from '@/types';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

type AvatarProps = {
  profile: Pick<Profile, 'name' | 'initials' | 'color' | 'photo_url'>;
  size: AvatarSize;
  className?: string;
};

const SIZE_PX: Record<AvatarSize, number> = {
  xs: 28,
  sm: 30,
  md: 36,
  lg: 84,
  xl: 112,
};

export default function Avatar({ profile, size, className = '' }: AvatarProps) {
  const px = SIZE_PX[size];
  const base = `inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${className}`;

  if (profile.photo_url) {
    return (
      <span className={base} style={{ width: px, height: px }}>
        <Image
          src={profile.photo_url}
          alt={profile.name}
          width={px}
          height={px}
          className='size-full object-cover'
        />
      </span>
    );
  }

  // Un color guardado que ya no existe cae en el primero de la lista.
  const colors = AVATAR_COLORS[profile.color] ?? AVATAR_COLORS.purple;

  return (
    <span
      role='img'
      aria-label={profile.name}
      className={`${base} font-display font-semibold`}
      style={{
        width: px,
        height: px,
        fontSize: Math.max(12, Math.round(px * 0.36)),
        backgroundColor: colors.bg,
        color: colors.text,
      }}>
      <span aria-hidden='true'>{profile.initials}</span>
    </span>
  );
}
