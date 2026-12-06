import { useState, type ReactNode } from 'react';
import { cx } from './ui';

/**
 * Editorial illustrations for the marketing pages.
 * Each <Scene> renders a warm SVG vignette. Drop a real photo at the given
 * `photo` path in /public (e.g. public/img/why-walk.jpg) and it replaces the
 * illustration automatically; if the file is missing, the illustration stays.
 */
export function Scene({ photo, alt, children, className, eager, position }: { photo?: string; alt: string; children: ReactNode; className?: string; eager?: boolean; position?: string }) {
  const [ok, setOk] = useState(true);
  return (
    <div className={cx('relative overflow-hidden', className)} role="img" aria-label={alt}>
      <div className="absolute inset-0 [&>svg]:h-full [&>svg]:w-full">{children}</div>
      {photo && ok ? (
        <img src={photo} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setOk(false)} className="absolute inset-0 h-full w-full object-cover" style={position ? { objectPosition: position } : undefined} />
      ) : null}
    </div>
  );
}

/** Three figures walking a woodland path at golden hour. */
export function WalkScene() {
  return (
    <svg viewBox="0 0 400 420" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="ws-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F7E2B4" />
          <stop offset="0.55" stopColor="#E9B964" />
          <stop offset="1" stopColor="#9C7A3E" />
        </linearGradient>
        <radialGradient id="ws-sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFF7DE" />
          <stop offset="0.35" stopColor="#FBE2A6" stopOpacity="0.85" />
          <stop offset="1" stopColor="#FBE2A6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ws-path" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E8C98D" />
          <stop offset="1" stopColor="#8E6B3A" />
        </linearGradient>
      </defs>
      <rect width="400" height="420" fill="url(#ws-sky)" />
      <circle cx="250" cy="150" r="150" fill="url(#ws-sun)" />
      {/* far trees */}
      <g fill="#6E6A3C" opacity="0.55">
        <path d="M0 230 Q30 120 60 230 Q90 140 120 230 Q150 110 180 230 H0Z" />
        <path d="M290 230 Q320 120 350 230 Q375 150 400 230 V240 H290Z" />
      </g>
      {/* trunks */}
      <g fill="#3C3520">
        <rect x="18" y="40" width="14" height="300" rx="5" />
        <rect x="70" y="90" width="9" height="240" rx="4" />
        <rect x="335" y="30" width="16" height="320" rx="6" />
        <rect x="372" y="70" width="10" height="280" rx="4" />
      </g>
      <g fill="#4F5B2E" opacity="0.85">
        <ellipse cx="30" cy="60" rx="70" ry="60" />
        <ellipse cx="360" cy="50" rx="80" ry="64" />
      </g>
      {/* ground + path */}
      <path d="M0 300 Q200 270 400 300 V420 H0Z" fill="#5E6232" />
      <path d="M175 270 Q200 268 225 270 L300 420 H100 Z" fill="url(#ws-path)" />
      <g fill="#7C7B3E" opacity="0.7">
        <path d="M0 330 q20 -20 40 0 q20 -18 40 0 q10 -10 30 6 L90 420 H0Z" />
        <path d="M400 330 q-20 -20 -40 0 q-20 -18 -40 0 q-10 -10 -30 6 L310 420 H400Z" />
      </g>
      {/* family from behind, arms around each other */}
      <g fill="#2A241A">
        {/* parent */}
        <circle cx="200" cy="246" r="11" />
        <path d="M186 258 h28 l5 44 h-6 l-3 52 h-9 l-1 -40 h-1 l-1 40 h-9 l-3 -52 h-6z" />
        {/* left child */}
        <circle cx="172" cy="282" r="8" />
        <path d="M162 291 h20 l3 30 h-4 l-2 34 h-6 l-1 -26 h-1 l-1 26 h-6 l-2 -34 h-4z" />
        {/* right child */}
        <circle cx="229" cy="285" r="7.5" />
        <path d="M220 293 h18 l3 28 h-4 l-2 32 h-5 l-1 -24 h-1 l-1 24 h-5 l-2 -32 h-4z" />
      </g>
      <path d="M181 296 Q186 286 192 278 M209 278 Q216 288 224 298" stroke="#2A241A" strokeWidth="5" strokeLinecap="round" fill="none" />
      <rect width="400" height="420" fill="#F8D48A" opacity="0.08" />
    </svg>
  );
}

/** Kitchen table late at night: laptop glow, lamp, a moon in the window. */
export function NightTableScene() {
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <radialGradient id="nt-lamp" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#F3C46E" stopOpacity="0.55" />
          <stop offset="1" stopColor="#F3C46E" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nt-screen" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#BFD8E8" stopOpacity="0.5" />
          <stop offset="1" stopColor="#BFD8E8" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="300" fill="#16211D" />
      <rect x="250" y="34" width="110" height="120" rx="4" fill="#1F3340" />
      <path d="M305 34 V154 M250 94 H360" stroke="#16211D" strokeWidth="5" />
      <circle cx="334" cy="62" r="11" fill="#E9E4CF" />
      <circle cx="90" cy="150" r="140" fill="url(#nt-lamp)" />
      <path d="M70 70 h40 l12 34 h-64z" fill="#C98E35" />
      <rect x="88" y="104" width="4" height="76" fill="#3A3226" />
      <rect x="0" y="200" width="400" height="100" fill="#4A3524" />
      <rect x="0" y="200" width="400" height="6" fill="#5C4330" />
      <circle cx="210" cy="190" r="110" fill="url(#nt-screen)" />
      <path d="M160 200 l14 -66 h88 l-14 66z" fill="#2B3438" />
      <path d="M166 196 l12 -56 h78 l-12 56z" fill="#9CC0D4" opacity="0.85" />
      <g stroke="#2B3438" strokeWidth="2" opacity="0.5">
        <path d="M182 152 h40 M180 162 h56 M178 172 h30 M176 182 h48" />
      </g>
      <rect x="150" y="200" width="120" height="6" rx="2" fill="#3A4448" />
      <rect x="300" y="182" width="20" height="22" rx="3" fill="#D8D2C2" />
      <path d="M320 188 q8 0 8 7 q0 7 -8 7" stroke="#D8D2C2" strokeWidth="3" fill="none" />
      <g fill="#E8E1CF" opacity="0.9">
        <path d="M60 214 l50 -6 l6 30 l-50 6z" />
        <path d="M70 226 l40 -5 M72 234 l30 -4" stroke="#A9A08A" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

/** A dinner table from above, nobody on a phone. */
export function DinnerScene() {
  const plates: Array<[number, number]> = [
    [110, 90],
    [290, 90],
    [110, 210],
    [290, 210],
  ];
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <radialGradient id="dn-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#F6CF83" stopOpacity="0.55" />
          <stop offset="1" stopColor="#F6CF83" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="dn-wood" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8A5A34" />
          <stop offset="1" stopColor="#5E3B22" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#dn-wood)" />
      <g stroke="#6B4529" strokeWidth="1.2" opacity="0.6">
        {Array.from({ length: 9 }, (_, i) => (
          <path key={i} d={`M0 ${18 + i * 34} Q200 ${10 + i * 34} 400 ${22 + i * 34}`} fill="none" />
        ))}
      </g>
      <circle cx="200" cy="150" r="170" fill="url(#dn-glow)" />
      <rect x="150" y="40" width="100" height="220" rx="6" fill="#E9E0CC" opacity="0.92" />
      {plates.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="40" fill="#F4EFE4" />
          <circle cx={x} cy={y} r="28" fill="#E8DFCC" />
          <circle cx={x - 6} cy={y - 4} r="9" fill="#5C7B4A" />
          <circle cx={x + 8} cy={y + 6} r="8" fill="#C9763C" />
          <rect x={x + 46} y={y - 26} width="4" height="52" rx="2" fill="#B9B2A3" />
        </g>
      ))}
      <circle cx="200" cy="150" r="30" fill="#D9CDB4" />
      <circle cx="200" cy="150" r="22" fill="#B4542B" opacity="0.85" />
      <circle cx="200" cy="95" r="7" fill="#F1EBDD" />
      <circle cx="200" cy="95" r="3" fill="#F7C35C" />
      <circle cx="200" cy="205" r="7" fill="#F1EBDD" />
      <circle cx="200" cy="205" r="3" fill="#F7C35C" />
      {/* two hands meeting across the table */}
      <path d="M0 160 q60 -6 120 -2 q14 2 18 10 q-4 8 -18 8 q-60 2 -120 -2z" fill="#C89676" />
      <path d="M400 168 q-70 -4 -116 -2 q-16 2 -18 10 q4 8 18 8 q60 2 116 -2z" fill="#8F5F43" />
    </svg>
  );
}

/** A single page and a closed laptop in morning light. */
export function OnePageScene({ align = 'xMidYMid' }: { align?: string }) {
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio={`${align} slice`} aria-hidden>
      <defs>
        <linearGradient id="op-wall" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#F3EADA" />
          <stop offset="1" stopColor="#E5D7BE" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#op-wall)" />
      <rect x="20" y="20" width="120" height="150" rx="4" fill="#FFFBF1" />
      <path d="M80 20 V170 M20 95 H140" stroke="#E5D7BE" strokeWidth="5" />
      <path d="M20 170 L60 300 H0 V170z" fill="#FFF6DF" opacity="0.6" />
      <g transform="translate(300 70)">
        <rect x="-2" y="40" width="4" height="60" fill="#6C7A4E" />
        <ellipse cx="-14" cy="40" rx="18" ry="8" fill="#5D7A4B" transform="rotate(-30 -14 40)" />
        <ellipse cx="14" cy="30" rx="18" ry="8" fill="#6F8D58" transform="rotate(25 14 30)" />
        <ellipse cx="-8" cy="18" rx="16" ry="7" fill="#5D7A4B" transform="rotate(-50 -8 18)" />
        <path d="M-16 100 h32 l-4 30 h-24z" fill="#B4542B" />
      </g>
      <rect x="0" y="200" width="400" height="100" fill="#B98A5B" />
      <rect x="0" y="200" width="400" height="5" fill="#C99A6A" />
      <rect x="70" y="214" width="150" height="14" rx="4" fill="#3F4B47" />
      <rect x="70" y="214" width="150" height="4" rx="2" fill="#56635E" />
      <g transform="rotate(-6 270 240)">
        <rect x="230" y="210" width="80" height="62" rx="2" fill="#FFFDF7" />
        <rect x="240" y="220" width="40" height="5" rx="2" fill="#122620" />
        <rect x="240" y="232" width="58" height="3" rx="1.5" fill="#B8B1A2" />
        <rect x="240" y="240" width="52" height="3" rx="1.5" fill="#B8B1A2" />
        <rect x="240" y="252" width="30" height="7" rx="2" fill="#D99B26" />
      </g>
      <rect x="330" y="216" width="22" height="24" rx="4" fill="#2E6F56" />
      <path d="M352 222 q8 0 8 7 q0 7 -8 7" stroke="#2E6F56" strokeWidth="3" fill="none" />
    </svg>
  );
}
