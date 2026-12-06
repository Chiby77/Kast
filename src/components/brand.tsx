import { useId } from 'react';
import { cx } from './ui';
import { Link } from '../lib/router';

export function KMark({ className = 'size-8' }: { className?: string }) {
  const g = useId();
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <defs>
        <linearGradient id={g} x1="0" x2="1" y1="1" y2="0">
          <stop offset="0" stopColor="#D99B26" />
          <stop offset="1" stopColor="#F2C35E" />
        </linearGradient>
      </defs>
      <rect x="7" y="5" width="7" height="30" rx="1.5" fill="#122620" />
      <path d="M14 22 L29 5 H37 L21 22 Z" fill="#2E6F56" />
      <path d="M4 30 C14 26 22 22 37 35 L30 35 C22 28 14 29 4 33 Z" fill={`url(#${g})`} />
    </svg>
  );
}

export function Logo({ light = false, to = '/' }: { light?: boolean; to?: string }) {
  return (
    <Link to={to} className="flex items-center gap-2.5" aria-label="KAST home">
      <KMark />
      <span className={cx('serif text-[22px] font-semibold tracking-[0.12em]', light ? 'text-cream' : 'text-ink')}>KAST</span>
    </Link>
  );
}

/**
 * Audit Shield: a shield-shaped gauge with a sunset landscape inside.
 * `score` 0–100 fills the gold arc; tone shifts with the status.
 */
export function ShieldGauge({ score, label, sub, size = 260, tone = 'good' }: { score: number; label: string; sub?: string; size?: number; tone?: 'good' | 'warn' | 'bad' }) {
  const id = useId().replace(/:/g, '');
  const pct = Math.max(0, Math.min(100, score));
  const ring = tone === 'good' ? '#D99B26' : tone === 'warn' ? '#E0A93B' : '#B4542B';
  const shieldPath = 'M100 8 L182 36 C182 120 156 176 100 206 C44 176 18 120 18 36 Z';
  return (
    <svg viewBox="0 0 200 214" width={size} height={size * 1.07} role="img" aria-label={`Audit Shield ${label}, score ${Math.round(pct)} out of 100`}>
      <defs>
        <linearGradient id={`sky${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F7D9A0" />
          <stop offset="0.55" stopColor="#F2B865" />
          <stop offset="1" stopColor="#C9824A" />
        </linearGradient>
        <linearGradient id={`hill${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2E6F56" />
          <stop offset="1" stopColor="#122620" />
        </linearGradient>
        <radialGradient id={`sun${id}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFF4D6" />
          <stop offset="1" stopColor="#FFF4D6" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`clip${id}`}>
          <path d={shieldPath} />
        </clipPath>
        <filter id={`glow${id}`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <path d={shieldPath} fill="none" stroke={ring} strokeOpacity="0.35" strokeWidth="10" filter={`url(#glow${id})`} />
      <g clipPath={`url(#clip${id})`}>
        <rect width="200" height="214" fill={`url(#sky${id})`} />
        <circle cx="100" cy="112" r="46" fill={`url(#sun${id})`} />
        <circle cx="100" cy="116" r="17" fill="#FFF1CC" />
        <path d="M0 132 C40 112 70 118 100 128 C130 138 160 118 200 124 V214 H0 Z" fill="#3E7A5F" opacity="0.7" />
        <path d="M0 150 C50 132 90 146 120 150 C150 154 175 140 200 146 V214 H0 Z" fill={`url(#hill${id})`} />
        {/* family walking together */}
        <g fill="#122620" transform="translate(77 120)">
          <circle cx="8" cy="3" r="3.4" />
          <path d="M4.6 7 h6.8 l1.4 13 h-2.6 l-0.6 11 h-3 l-0.6-11 h-2.6z" />
          <circle cx="23" cy="13" r="2.4" />
          <path d="M20.6 16 h4.8 l1 9 h-1.8 l-0.4 6.5 h-2.4 l-0.4-6.5 h-1.8z" />
          <circle cx="37" cy="4" r="3.2" />
          <path d="M33.6 8 h6.8 l2.6 14 h-3.2 l-0.6 9 h-3 l-0.6-9 h-2.8z" />
          <path d="M12 12 L20.6 18 M25.4 18 L34 13" stroke="#122620" strokeWidth="1.3" />
        </g>
      </g>
      <path d={shieldPath} fill="none" stroke="#122620" strokeWidth="3" />
      <path d={shieldPath} fill="none" stroke={ring} strokeWidth="4.5" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} style={{ transition: 'stroke-dasharray 0.7s cubic-bezier(.16,1,.3,1)' }} />
      <rect x="40" y="152" width="120" height="44" rx="10" fill="#122620" opacity="0.88" />
      <text x="100" y="170" textAnchor="middle" fontFamily="Source Serif 4 Variable, Georgia, serif" fontSize="11" letterSpacing="2.2" fill="#F8F6F0" fontWeight="600">AUDIT SHIELD</text>
      <text x="100" y="188" textAnchor="middle" fontFamily="Inter Variable, Inter, sans-serif" fontSize="10.5" fontWeight="700" fill={tone === 'good' ? '#F2C35E' : tone === 'warn' ? '#F2C35E' : '#F4A27E'}>
        {label.toUpperCase()}
      </text>
      {sub ? (
        <text x="100" y="30" textAnchor="middle" fontFamily="Inter Variable, Inter, sans-serif" fontSize="9" fontWeight="700" fill="#122620" opacity="0.7">
          {sub}
        </text>
      ) : null}
    </svg>
  );
}

export const statusTone = (s: string): 'good' | 'warn' | 'bad' => (s === 'aligned' || s === 'no-profit' ? 'good' : s === 'review' ? 'bad' : 'warn');
