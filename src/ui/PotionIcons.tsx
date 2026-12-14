// 물약 아이콘 (HUD·메뉴 범례·아이템 도감). 3D 물약과 같은 모양·색.
// 아래 액체 모양은 몸통 원(중심 32,40 · 반지름 18)의 y=35 아래쪽에 물결 윗면을 얹은 것.
import type { ReactNode } from 'react';

type IconProps = { className?: string };

const LIQUID = 'M14.71 35 Q23.4 30.5 32 35 T49.29 35 A18 18 0 1 1 14.71 35 Z';
const WAVE = 'M14.71 35 Q23.4 30.5 32 35 T49.29 35';

function Flask({
  className,
  halo,
  glass,
  lip,
  liquid,
  wave,
  children,
}: IconProps & { halo: string; glass: string; lip: string; liquid: string; wave: string; children: ReactNode }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="40" r="23" fill={halo} opacity="0.28" />
      <rect x="26" y="15" width="12" height="11" rx="2" fill={glass} />
      <circle cx="32" cy="40" r="18" fill={glass} />
      <path d={LIQUID} fill={liquid} />
      <path d={WAVE} stroke={wave} strokeWidth="2" fill="none" />
      {children}
      <path d="M20 33 Q21.5 27.5 27 25" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.85" />
      <rect x="23.5" y="12" width="17" height="5" rx="2.5" fill={lip} />
      <rect x="26.5" y="3.5" width="11" height="10" rx="3" fill="#c98f5a" />
      <rect x="26.5" y="3.5" width="11" height="3.2" rx="1.6" fill="#e2ad7a" />
    </svg>
  );
}

/** 그림자 물약: 하얀 눈만 뜬 검은 그림자 액체 */
export function ShadowPotionIcon({ className }: IconProps) {
  return (
    <Flask className={className} halo="#a78bfa" glass="#d9ccff" lip="#efe9ff" liquid="#2a1d55" wave="#5b3fd6">
      <ellipse cx="26" cy="45" rx="3" ry="4.2" fill="#fff" />
      <ellipse cx="38" cy="45" rx="3" ry="4.2" fill="#fff" />
      <path d="M52 13 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" fill="#efe9ff" />
    </Flask>
  );
}

/** 스피드 물약: 하얀 번개 무늬가 든 노란 액체, 왼쪽에 속도선 */
export function SpeedPotionIcon({ className }: IconProps) {
  return (
    <Flask className={className} halo="#ffe04a" glass="#fff4cc" lip="#fffbe8" liquid="#ffbf1f" wave="#ff9d00">
      <path d="M34.5 37 L27 46.5 H31.8 L29.5 55 L37.5 44.5 H32.8 Z" fill="#fff" />
      <g stroke="#ffe04a" strokeWidth="3" strokeLinecap="round">
        <path d="M4 30 H11" />
        <path d="M1.5 40 H10" />
        <path d="M4 50 H11" />
      </g>
    </Flask>
  );
}
