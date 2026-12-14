// 그림자 물약 아이콘 (HUD·메뉴 범례): 코르크 마개 유리병에 하얀 눈만 뜬 검은 그림자 액체. 3D 물약과 같은 색.
// 아래 액체 모양은 몸통 원(중심 32,40 · 반지름 18)의 y=35 아래쪽에 물결 윗면을 얹은 것.
export function PotionIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="40" r="23" fill="#a78bfa" opacity="0.28" />
      <rect x="26" y="15" width="12" height="11" rx="2" fill="#d9ccff" />
      <circle cx="32" cy="40" r="18" fill="#d9ccff" />
      <path d="M14.71 35 Q23.4 30.5 32 35 T49.29 35 A18 18 0 1 1 14.71 35 Z" fill="#2a1d55" />
      <path d="M14.71 35 Q23.4 30.5 32 35 T49.29 35" stroke="#5b3fd6" strokeWidth="2" fill="none" />
      <ellipse cx="26" cy="45" rx="3" ry="4.2" fill="#fff" />
      <ellipse cx="38" cy="45" rx="3" ry="4.2" fill="#fff" />
      <path d="M20 33 Q21.5 27.5 27 25" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.85" />
      <rect x="23.5" y="12" width="17" height="5" rx="2.5" fill="#efe9ff" />
      <rect x="26.5" y="3.5" width="11" height="10" rx="3" fill="#c98f5a" />
      <rect x="26.5" y="3.5" width="11" height="3.2" rx="1.6" fill="#e2ad7a" />
      <path d="M52 13 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" fill="#efe9ff" />
    </svg>
  );
}
