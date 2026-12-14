// 장난감(토이) 스타일 공통 도구: 둥근 모서리 상자, 색감 보정.
// 사실감 대신 '모서리가 둥근 무광 장난감'처럼 보이게 모든 장면이 같이 쓴다. (외곽선은 v1.14에서 뺌)
import { Color, SRGBColorSpace } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// ---------- 둥근 모서리 상자 ----------
const boxCache = new Map<string, RoundedBoxGeometry>();

/** 둥근 모서리 상자 (같은 크기는 한 번만 만들어 함께 쓴다). r 을 안 주면 가장 짧은 변에 맞춰 자동 */
export function roundBox(w: number, h: number, d: number, r?: number) {
  const radius = r ?? Math.min(0.1, Math.min(w, h, d) * 0.22);
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${radius.toFixed(3)}`;
  let g = boxCache.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, 2, radius);
    boxCache.set(key, g);
  }
  return g;
}

// ---------- 색감 ----------
const hsl = { h: 0, s: 0, l: 0 };
const tmp = new Color();
const toyCache = new Map<string, string>();

/**
 * 색감 통일: 채도를 조금 올리고 어두운 색을 살짝 띄워 파스텔 장난감처럼.
 * 거의 회색인 색은 색조가 없으므로 채도를 건드리지 않는다.
 * k = 보정 세기 (넓은 바닥처럼 화면을 많이 차지하는 건 약하게)
 */
export function toyColor(hex: string, k = 1) {
  const cacheKey = `${hex}|${k}`;
  let out = toyCache.get(cacheKey);
  if (out) return out;
  tmp.set(hex).getHSL(hsl, SRGBColorSpace);
  const s = hsl.s < 0.06 ? hsl.s : Math.min(1, hsl.s * (1 + 0.3 * k) + 0.04 * k);
  const l = Math.min(0.94, hsl.l * (1 - 0.08 * k) + 0.07 * k);
  tmp.setHSL(hsl.h, s, l, SRGBColorSpace);
  out = `#${tmp.getHexString(SRGBColorSpace)}`;
  toyCache.set(cacheKey, out);
  return out;
}
