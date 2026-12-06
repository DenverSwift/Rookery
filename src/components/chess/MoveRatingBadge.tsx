import type { MoveRating } from '../../types/chess';

interface MoveRatingBadgeProps {
  rating: MoveRating;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const RATING_META: Record<MoveRating, { bg: string; ring: string; squareTint: string }> = {
  brilliant: { bg: '#26c2a3', ring: '#19947c', squareTint: 'rgba(38, 194, 163, 0.55)' },
  great: { bg: '#4aa3ff', ring: '#2b78c7', squareTint: 'rgba(74, 163, 255, 0.52)' },
  best: { bg: '#81b64c', ring: '#5c8a31', squareTint: 'rgba(129, 182, 76, 0.62)' },
  good: { bg: '#96bc4b', ring: '#6c8d2d', squareTint: 'rgba(150, 188, 75, 0.48)' },
  book: { bg: '#c9965b', ring: '#9c6e38', squareTint: 'rgba(201, 150, 91, 0.52)' },
  inaccuracy: { bg: '#f7c631', ring: '#c79914', squareTint: 'rgba(247, 198, 49, 0.58)' },
  mistake: { bg: '#ffa459', ring: '#cf7429', squareTint: 'rgba(255, 164, 89, 0.65)' },
  blunder: { bg: '#fa412d', ring: '#bf2211', squareTint: 'rgba(250, 65, 45, 0.68)' },
};

const SIZE_MAP = {
  xs: { box: 18, icon: 11 },
  sm: { box: 22, icon: 13 },
  md: { box: 28, icon: 16 },
  lg: { box: 36, icon: 21 },
} as const;

export function MoveRatingBadge({ rating, size = 'md', className = '' }: MoveRatingBadgeProps) {
  const { bg } = RATING_META[rating];
  const { box, icon } = SIZE_MAP[size];

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full shadow-sm select-none ${className}`}
      style={{ width: box, height: box, backgroundColor: bg }}
      aria-label={rating}
    >
      <RatingGlyph rating={rating} size={icon} />
    </span>
  );
}

function RatingGlyph({ rating, size }: { rating: MoveRating; size: number }) {
  switch (rating) {
    case 'brilliant':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M8.2 4.5L7.6 14.5M15.8 4.5L15.2 14.5" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="7.4" cy="19" r="1.9" fill="#fff" />
          <circle cx="15" cy="19" r="1.9" fill="#fff" />
        </svg>
      );
    case 'great':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M12 4.5L12 14.5" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="12" cy="19.2" r="2.1" fill="#fff" />
        </svg>
      );
    case 'best':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="#fff">
          <path d="M12 2.2l2.95 6 6.6.96-4.78 4.65 1.13 6.57L12 17.27 6.1 20.38l1.13-6.57L2.45 9.16l6.6-.96L12 2.2z" />
        </svg>
      );
    case 'good':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'book':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path
            d="M3 6h5.5a3.5 3.5 0 0 1 3.5 3.5V19a2.5 2.5 0 0 0-2.5-2.5H3V6zM21 6h-5.5A3.5 3.5 0 0 0 12 9.5V19a2.5 2.5 0 0 1 2.5-2.5H21V6z"
            stroke="#fff"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'inaccuracy':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path
            d="M5.5 8.2C5.9 6.3 7.3 5.2 9.2 5.2c1.8 0 3.1 1.1 3.1 2.7 0 1.4-.9 2.2-1.9 2.9-.8.6-1.2 1.1-1.2 2.2v.6"
            stroke="#fff"
            strokeWidth="2.7"
            strokeLinecap="round"
          />
          <circle cx="9.2" cy="18.2" r="1.6" fill="#fff" />
          <path d="M17.2 5.2v9" stroke="#fff" strokeWidth="2.9" strokeLinecap="round" />
          <circle cx="17.2" cy="18.2" r="1.6" fill="#fff" />
        </svg>
      );
    case 'mistake':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path
            d="M8.5 8.2C8.9 6.2 10.4 5 12.4 5c2.1 0 3.6 1.2 3.6 3.1 0 1.5-.9 2.4-2.1 3.2-.9.6-1.5 1.2-1.5 2.4v.6"
            stroke="#fff"
            strokeWidth="3.1"
            strokeLinecap="round"
          />
          <circle cx="12.4" cy="18.8" r="1.9" fill="#fff" />
        </svg>
      );
    case 'blunder':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path
            d="M5 8.2C5.3 6.4 6.5 5.3 8.1 5.3c1.6 0 2.7 1 2.7 2.5 0 1.2-.7 2-1.6 2.6-.7.5-1.1 1-1.1 2v.5"
            stroke="#fff"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle cx="8.1" cy="18.2" r="1.6" fill="#fff" />
          <path
            d="M13.5 8.2c.3-1.8 1.5-2.9 3.1-2.9 1.6 0 2.7 1 2.7 2.5 0 1.2-.7 2-1.6 2.6-.7.5-1.1 1-1.1 2v.5"
            stroke="#fff"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle cx="16.6" cy="18.2" r="1.6" fill="#fff" />
        </svg>
      );
  }
}
