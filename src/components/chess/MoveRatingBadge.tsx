import type { MoveRating } from '../../types/chess';

interface MoveRatingBadgeProps {
  rating: MoveRating;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'board';
  className?: string;
}

export const RATING_META: Record<MoveRating, { bg: string; ring: string; squareTint: string }> = {
  brilliant: { bg: '#1cb8a6', ring: '#148d7f', squareTint: 'rgba(28, 184, 166, 0.34)' },
  great: { bg: '#4b86d4', ring: '#3463a3', squareTint: 'rgba(75, 134, 212, 0.28)' },
  best: { bg: '#69a832', ring: '#4b7d20', squareTint: '' },
  excellent: { bg: '#84b94c', ring: '#5c8a31', squareTint: '' },
  good: { bg: '#6b9d78', ring: '#4d7758', squareTint: '' },
  book: { bg: '#b8844c', ring: '#8c6134', squareTint: '' },
  inaccuracy: { bg: '#e6b422', ring: '#b88d12', squareTint: 'rgba(230, 180, 34, 0.36)' },
  mistake: { bg: '#f08030', ring: '#bf601d', squareTint: 'rgba(240, 128, 48, 0.42)' },
  miss: { bg: '#e85942', ring: '#b53c29', squareTint: 'rgba(232, 89, 66, 0.42)' },
  blunder: { bg: '#e5392a', ring: '#b02418', squareTint: 'rgba(229, 57, 42, 0.48)' },
};

const SIZE_MAP = {
  xs: { box: 18, icon: 12 },
  sm: { box: 22, icon: 14 },
  md: { box: 28, icon: 18 },
  lg: { box: 38, icon: 24 },
} as const;

export function MoveRatingBadge({ rating, size = 'md', className = '' }: MoveRatingBadgeProps) {
  const { bg } = RATING_META[rating];

  if (size === 'board') {
    return (
      <span
        className={`inline-flex h-full w-full shrink-0 items-center justify-center rounded-full select-none ${className}`}
        style={{
          backgroundColor: bg,
          boxShadow: '0 0 0 2px #1b1f27, 0 2px 6px rgba(0,0,0,0.55)',
        }}
        aria-label={rating}
      >
        <RatingGlyph rating={rating} size="64%" />
      </span>
    );
  }

  const { box, icon } = SIZE_MAP[size];

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full shadow-[0_2px_4px_rgba(0,0,0,0.3)] select-none ${className}`}
      style={{ width: box, height: box, backgroundColor: bg }}
      aria-label={rating}
    >
      <RatingGlyph rating={rating} size={icon} />
    </span>
  );
}

function RatingGlyph({ rating, size }: { rating: MoveRating; size: number | string }) {
  switch (rating) {
    case 'brilliant':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M8.5 3.8L7.8 14.3M15.8 3.8L15.1 14.3" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
          <circle cx="7.6" cy="19.2" r="2.1" fill="#fff" />
          <circle cx="14.9" cy="19.2" r="2.1" fill="#fff" />
        </svg>
      );
    case 'great':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M12 3.8V14.3" stroke="#fff" strokeWidth="3.8" strokeLinecap="round" />
          <circle cx="12" cy="19.3" r="2.2" fill="#fff" />
        </svg>
      );
    case 'best':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="#fff">
          <path d="M12 2.2l2.95 6 6.6.96-4.78 4.65 1.13 6.57L12 17.27 6.1 20.38l1.13-6.57L2.45 9.16l6.6-.96L12 2.2z" />
        </svg>
      );
    case 'excellent':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="#fff">
          <path d="M2 11h4v10H2V11zm19.5.5c0-1.1-.9-2-2-2h-5.6l.85-4.1.03-.3c0-.4-.17-.78-.44-1.05L13.3 3 7.7 8.6c-.36.36-.7.86-.7 1.4v8.5c0 1.1.9 2 2 2h7.6c.83 0 1.54-.5 1.84-1.22l2.74-6.4c.1-.23.14-.48.14-.73l.18-.65z" />
        </svg>
      );
    case 'good':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M4.8 12.6l4.6 4.6L19.4 7.2" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'book':
      // Crisp solid open-book icon matching Chess.com's clean silhouette
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="#fff">
          <path d="M2.5 5.5C2.5 4.95 2.95 4.5 3.5 4.5H8.2C9.8 4.5 11.05 5.25 11.45 6.45V19.3C10.75 18.45 9.55 18 8.1 18H3.5C2.95 18 2.5 17.55 2.5 17V5.5Z" />
          <path d="M21.5 5.5C21.5 4.95 21.05 4.5 20.5 4.5H15.8C14.2 4.5 12.95 5.25 12.55 6.45V19.3C13.25 18.45 14.45 18 15.9 18H20.5C21.05 18 21.5 17.55 21.5 17V5.5Z" />
        </svg>
      );
    case 'inaccuracy':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path
            d="M5.2 8.2C5.6 6.2 7 5 9 5c1.9 0 3.2 1.1 3.2 2.8 0 1.4-.9 2.2-1.9 2.9-.8.6-1.3 1.1-1.3 2.2v.6"
            stroke="#fff"
            strokeWidth="2.9"
            strokeLinecap="round"
          />
          <circle cx="9" cy="18.6" r="1.7" fill="#fff" />
          <path d="M17.4 5v9.2" stroke="#fff" strokeWidth="3.1" strokeLinecap="round" />
          <circle cx="17.4" cy="18.6" r="1.7" fill="#fff" />
        </svg>
      );
    case 'mistake':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path
            d="M8.3 8.2C8.7 6.1 10.3 4.8 12.4 4.8c2.2 0 3.7 1.3 3.7 3.2 0 1.6-.9 2.5-2.1 3.3-.9.6-1.5 1.2-1.5 2.4v.6"
            stroke="#fff"
            strokeWidth="3.3"
            strokeLinecap="round"
          />
          <circle cx="12.4" cy="19" r="2" fill="#fff" />
        </svg>
      );
    case 'miss':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M6.2 6.2L17.8 17.8M17.8 6.2L6.2 17.8" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
        </svg>
      );
    case 'blunder':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path
            d="M4.8 8.2C5.1 6.3 6.4 5.1 8 5.1c1.7 0 2.8 1 2.8 2.6 0 1.2-.7 2-1.6 2.6-.7.5-1.1 1-1.1 2v.5"
            stroke="#fff"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="8" cy="18.5" r="1.7" fill="#fff" />
          <path
            d="M13.4 8.2c.3-1.9 1.6-3.1 3.2-3.1 1.7 0 2.8 1 2.8 2.6 0 1.2-.7 2-1.6 2.6-.7.5-1.1 1-1.1 2v.5"
            stroke="#fff"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="16.6" cy="18.5" r="1.7" fill="#fff" />
        </svg>
      );
  }
}
