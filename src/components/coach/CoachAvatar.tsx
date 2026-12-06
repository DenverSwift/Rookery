import { useState } from 'react';

export type CoachMood = 'neutral' | 'happy' | 'thinking';

interface CoachAvatarProps {
  mood?: CoachMood;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-12 w-12 rounded-xl',
  md: 'h-16 w-16 rounded-2xl',
  lg: 'h-20 w-20 rounded-2xl',
};

export function CoachAvatar({
  mood = 'neutral',
  size = 'lg',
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
        className="h-full w-full scale-[1.2] object-cover object-[50%_24%]"
        draggable={false}
      />
    </div>
  );
}
