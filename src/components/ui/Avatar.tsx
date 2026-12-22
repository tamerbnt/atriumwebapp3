import React from 'react';
import { AtriumAvatarSvg } from './AtriumAvatarSvg';
import { isValidAvatarPresetId } from './avatarPresets';

interface AvatarProps {
  name: string;
  size?: number;
  imageUrl?: string;
  avatarId?: string;
  className?: string;
}

const AVATAR_COLORS = [
  'var(--pri)',
  'var(--av-r1)',
  'var(--av-r2)',
  'var(--m1)',
  'var(--m2)',
  'var(--m3)',
  'var(--m4)',
];

export const Avatar: React.FC<AvatarProps> = ({
  name,
  size = 40,
  imageUrl,
  avatarId,
  className = '',
}) => {
  if (avatarId && isValidAvatarPresetId(avatarId)) {
    return (
      <AtriumAvatarSvg
        presetId={avatarId}
        size={size}
        title={name}
        className={`shadow-xs ${className}`}
      />
    );
  }

  const initial = name ? name.trim().charAt(0).toUpperCase() : '?';
  const colorIndex = (name || '').charCodeAt(0) % AVATAR_COLORS.length;
  const bgColor = AVATAR_COLORS[colorIndex];
  const fgColor = bgColor === 'var(--pri)' ? 'var(--on-pri)' : 'var(--ink)';

  if (imageUrl && !isValidAvatarPresetId(imageUrl)) {
    return (
      <img
        src={imageUrl}
        alt={name}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        style={{ width: size, height: size, borderRadius: '50%' }}
        className={`object-cover shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        backgroundColor: bgColor,
        color: fgColor,
        fontSize: Math.max(12, Math.round(size * 0.38)),
      }}
      className={`flex items-center justify-center font-semibold shrink-0 select-none shadow-sm ${className}`}
      title={name}
    >
      {initial}
    </div>
  );
};
