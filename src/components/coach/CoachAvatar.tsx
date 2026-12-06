import { useEffect, useState } from 'react';
import { getCoachName, getCoachSpriteUrl, type CoachMood } from '../../data/coaches';
import { useAppStore } from '../../store/useAppStore';
import type { CoachId } from '../../types/chess';

export type { CoachMood };

interface CoachAvatarProps {
  mood?: CoachMood;
  coachId?: CoachId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  alt?: string;
  interactive?: boolean;
  onClick?: () => void;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'h-8 w-8 rounded-lg',
  sm: 'h-12 w-12 rounded-xl',
  md: 'h-16 w-16 rounded-2xl',
  lg: 'h-20 w-20 rounded-2xl',
};

export function CoachAvatar({
  mood = 'neutral',
  coachId: coachIdProp,
  size = 'lg',
  className = '',
  alt,
  interactive = false,
  onClick,
}: CoachAvatarProps) {
  const { coachId: activeCoachId, lang, setCoachPickerOpen } = useAppStore();
  const resolvedCoachId = coachIdProp ?? activeCoachId;
  const preferredSrc = getCoachSpriteUrl(resolvedCoachId, mood);
  const fallbackSrc = getCoachSpriteUrl(resolvedCoachId, 'neutral');
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    setFailedSrc(null);
  }, [preferredSrc]);

  const src = failedSrc === preferredSrc ? fallbackSrc : preferredSrc;
  const label = alt ?? getCoachName(resolvedCoachId, lang);

  if (interactive || onClick) {
    return (
      <button
        type="button"
        onClick={onClick ?? (() => setCoachPickerOpen(true))}
        title={label}
        aria-label={label}
        className={`group shrink-0 cursor-pointer overflow-hidden bg-[#242934] shadow-[0_4px_0_#161a22] transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-[#81b64c] ${SIZE_CLASSES[size]} ${className}`}
      >
        <img
          src={src}
          alt={label}
          onError={() => setFailedSrc(preferredSrc)}
          className="h-full w-full scale-[1.2] object-cover object-[50%_24%] transition-transform duration-150 group-hover:scale-[1.24]"
          draggable={false}
        />
      </button>
    );
  }

  return (
    <div
      className={`shrink-0 overflow-hidden bg-[#242934] shadow-[0_4px_0_#161a22] ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src={src}
        alt={label}
        onError={() => setFailedSrc(preferredSrc)}
        className="h-full w-full scale-[1.2] object-cover object-[50%_24%]"
        draggable={false}
      />
    </div>
  );
}
