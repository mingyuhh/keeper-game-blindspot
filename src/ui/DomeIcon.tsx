import type { CSSProperties } from 'react';
// keeper 돔 CCTV 제품 사진 (투명 배경, data URI). 번들러가 쓰는 곳마다 data URI를 복사하지 않도록 이 컴포넌트 한 곳에서만 쓴다.
import domeUrl from '../assets/keeper-dome.png?inline';

/** 모으기 목표의 keeper CCTV 아이콘 */
export function DomeIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return <img src={domeUrl} alt="" className={className} style={style} draggable={false} />;
}
