// 장난감(토이) 스타일 공통 도구: 둥근 모서리 상자, 외곽선, 색감 보정.
// 사실감 대신 '모서리가 둥글고 테두리가 진한 무광 장난감'처럼 보이게 모든 장면이 같이 쓴다.
import { useLayoutEffect, type RefObject } from 'react';
import { BackSide, Box3, Color, Mesh, MeshBasicMaterial, Object3D, SRGBColorSpace, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const OUTLINE_COLOR = '#353d54'; // 남색 계열이지만 너무 진하지 않게 (v1.13: #151b2b → 연하게)
export const OUTLINE = 0.03; // 매장·집기 외곽선 두께 (m). 기본 시점에서 1px 남짓
export const OUTLINE_FIGURE = 0.022; // 사람·카메라처럼 작은 것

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

// ---------- 외곽선 ----------
// 같은 모양을 조금 크게 키운 뒤 뒷면만 진하게 칠하는 방식(inverted hull): 앞면 뒤로 테두리만 삐져나와 보인다.
const outlineMat = new MeshBasicMaterial({ color: OUTLINE_COLOR, side: BackSide });
const box = new Box3();
const size = new Vector3();
const center = new Vector3();
const MIN_SIZE = 0.05; // 이보다 얇은 것(간판·바닥 같은 판, 작은 LED)은 건너뜀
const noRaycast = () => undefined;

function opaque(m: Mesh['material']) {
  const list = Array.isArray(m) ? m : [m];
  return list.every((x) => !x.transparent && x.visible !== false);
}

/** root 아래의 불투명한 입체 메시마다 외곽선을 붙이고, 붙인 것들을 떼는 함수를 돌려준다 */
export function addOutlines(root: Object3D, thickness = OUTLINE) {
  const added: Mesh[] = [];
  const targets: Mesh[] = [];
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || m.userData.isOutline || m.userData.outlined || m.userData.noOutline) return;
    if (!opaque(m.material)) return;
    targets.push(m);
  });
  for (const m of targets) {
    const g = m.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    box.copy(g.boundingBox!);
    box.getSize(size);
    if (Math.min(size.x, size.y, size.z) < MIN_SIZE) continue;
    box.getCenter(center);
    const o = new Mesh(g, outlineMat);
    o.scale.set((size.x + thickness * 2) / size.x, (size.y + thickness * 2) / size.y, (size.z + thickness * 2) / size.z);
    // 상자 중심을 기준으로 키운다 (반구처럼 원점이 가운데가 아닌 모양도 고르게)
    o.position.set(center.x * (1 - o.scale.x), center.y * (1 - o.scale.y), center.z * (1 - o.scale.z));
    o.userData.isOutline = true;
    o.raycast = noRaycast;
    o.renderOrder = m.renderOrder;
    m.add(o);
    m.userData.outlined = true;
    added.push(o);
  }
  return () => {
    for (const o of added) {
      o.parent && (o.parent.userData.outlined = false);
      o.removeFromParent();
    }
  };
}

/** 컴포넌트가 그려진 직후 그 아래 메시에 외곽선을 붙인다 (자식 컴포넌트가 먼저 붙인 건 건너뜀) */
export function useOutlines(ref: RefObject<Object3D | null>, thickness = OUTLINE, deps: unknown[] = []) {
  useLayoutEffect(() => {
    if (!ref.current) return;
    return addOutlines(ref.current, thickness);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
