import React from 'react';

interface BadgeArtProps {
  iconKey: string;
  unlocked: boolean;
  tier: string;
  size?: number;
}

const TIER_COLORS: Record<string, { bg: string; stroke: string; accent: string }> = {
  Bronze: { bg: '#FEF3C7', stroke: '#B45309', accent: '#D97706' },
  Silver: { bg: '#F1F5F9', stroke: '#475569', accent: '#64748B' },
  Gold: { bg: '#FEF9C3', stroke: '#A16207', accent: '#CA8A04' },
  Platinum: { bg: '#E0F2FE', stroke: '#0369A1', accent: '#0284C7' },
  Emerald: { bg: '#DCFCE7', stroke: '#14532D', accent: '#16A34A' },
  Custom: { bg: '#ECFDF5', stroke: '#065F46', accent: '#10B981' },
};

export const BadgeArt: React.FC<BadgeArtProps> = ({ iconKey, unlocked, tier, size = 56 }) => {
  const palette = unlocked
    ? TIER_COLORS[tier] || TIER_COLORS.Emerald
    : { bg: '#F1F5F9', stroke: '#94A3B8', accent: '#CBD5E1' };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={unlocked ? '' : 'opacity-65'}
      aria-hidden="true"
    >
      <polygon
        points="32,4 56,18 56,46 32,60 8,46 8,18"
        fill={palette.bg}
        stroke={palette.stroke}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <polygon
        points="32,10 50,20.5 50,43.5 32,54 14,43.5 14,20.5"
        stroke={palette.accent}
        strokeWidth="1.2"
        strokeDasharray={unlocked ? undefined : '3 3'}
        fill="none"
      />
      {iconKey === 'sprout' && (
        <path
          d="M32 45V27M32 34C26 34 22 29.5 22 23C28 23 32 27 32 34ZM32 30C32 23.5 36.5 19 42 19C42 25.5 38 30 32 30Z"
          stroke={palette.stroke}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {iconKey === 'leaf' && (
        <path
          d="M22 42C22 28 31 20 43 20C43 32 35 42 22 42ZM22 42L36 28"
          stroke={palette.stroke}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {iconKey === 'shield' && (
        <path
          d="M32 18L44 23V32C44 39.5 38.5 44.5 32 47C25.5 44.5 20 39.5 20 32V23L32 18ZM28 32L31 35L37 28"
          stroke={palette.stroke}
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {iconKey === 'recycle' && (
        <path
          d="M27 23L32 17L37 23M42 30L45 36L39 39M22 39L19 33L25 30M26 39H38M29 21L23 31M35 21L41 31"
          stroke={palette.stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {iconKey === 'crown' && (
        <path
          d="M19 41H45L43 25L36 32L32 22L28 32L21 25L19 41ZM19 45H45"
          stroke={palette.stroke}
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {!['sprout', 'leaf', 'shield', 'recycle', 'crown'].includes(iconKey) && (
        <path
          d="M32 18L35.8 25.7L44.3 26.9L38.1 32.9L39.6 41.3L32 37.3L24.4 41.3L25.9 32.9L19.7 26.9L28.2 25.7L32 18Z"
          stroke={palette.stroke}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};
