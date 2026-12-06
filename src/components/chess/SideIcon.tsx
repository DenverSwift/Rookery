import type { Side } from '../../types/chess';

interface SideIconProps {
  side: Side;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * High-contrast geometric UI badge for White/Black side selectors & tags.
 * Designed specifically for small UI sizes (18-24px) where detailed board SVGs blur out.
 */
export function SideIcon({ side, size = 'md', className = '' }: SideIconProps) {
  const isWhite = side === 'white';
  const boxCls = size === 'sm' ? 'h-4.5 w-4.5 rounded-[5px]' : 'h-6 w-6 rounded-md';
  const svgSize = size === 'sm' ? 12 : 16;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border select-none ${boxCls} ${
        isWhite
          ? 'border-[#d6dce6] bg-[#f7f9fc] text-[#1e2430] shadow-[0_2px_0_#b7c0cf]'
          : 'border-white/25 bg-[#161922] text-[#e2e8f0] shadow-[0_2px_0_#0b0d12]'
      } ${className}`}
      aria-hidden="true"
    >
      {/* Crisp geometric chess king silhouette (24x24 pixel-aligned) */}
      <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="currentColor">
        <path d="M11 2h2v2.5h2.2v2H13V8.2c2.8.45 5.2 2.35 5.2 5.05 0 2.1-1.3 3.75-2.85 4.75H8.65C7.1 17 5.8 15.35 5.8 13.25c0-2.7 2.4-4.6 5.2-5.05V6.5H8.8v-2H11V2z" />
        <rect x="6.5" y="19" width="11" height="2.6" rx="1.2" />
      </svg>
    </span>
  );
}
