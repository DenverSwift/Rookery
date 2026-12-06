import { useState } from 'react';

export type CoachMood = 'neutral' | 'happy' | 'thinking';

interface CoachAvatarProps {
  mood?: CoachMood;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-11 w-11 rounded-xl',
  md: 'h-14 w-14 rounded-2xl',
  lg: 'h-20 w-20 rounded-2xl',
};

export function CoachAvatar({
  mood = 'neutral',
  size = 'md',
  className = '',
  alt = 'Михаил',
}: CoachAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const preferredSrc = `/mascot/coach-${mood}.jpg`;
  const src = failedSrc === preferredSrc ? '/mascot/coach-neutral.jpg' : preferredSrc;

  return (
    <div
      className={`shrink-0 overflow-hidden bg-[#242934] shadow-[0_4px_0_#161a22] ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src={src}
        alt={alt}
        onError={() => setFailedSrc(preferredSrc)}
        className="h-full w-full object-cover"
        draggable={false}
      />
    </div>
  );
}
