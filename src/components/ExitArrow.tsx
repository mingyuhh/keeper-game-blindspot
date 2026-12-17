// 출구가 열린 뒤 주인공 머리 위에 뜨는 '>>>' 화살표: 출구(북쪽 벽의 문) 쪽을 곧장 가리키고,
// 뒤에서 앞으로 차례로 밝아져 흐르듯 보인다. 진열대에 가려지지 않게 늘 위에 그리고, 문 앞에 오면 사라진다.
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Group, MeshBasicMaterial, Shape, ShapeGeometry } from 'three';
import { PLAYER } from '../game/config';
import { runtime } from '../game/runtime';
import { useGame } from '../game/store';
import { AURA } from './ExitDoor';

const COUNT = 3;
const GAP = 0.34; // 꺾쇠 사이 간격
const SIZE = 2.0; // 전체 크기 배율 (꺾쇠 하나 폭 약 0.8m, 세 개 길이 약 2m)
const ABOVE = 0.8; // 머리 위로 띄우는 높이
const HIDE_NEAR = 1.6; // 문까지 이 거리 안이면 숨김

// '>' 꺾쇠 하나 (오른쪽 = 진행 방향, 가로 0.31 · 세로 0.4, 가운데가 원점)
const CHEVRON = (() => {
  const s = new Shape();
  const pts: [number, number][] = [
    [-0.045, 0.2],
    [0.155, 0],
    [-0.045, -0.2],
    [-0.155, -0.2],
    [0.045, 0],
    [-0.155, 0.2],
  ];
  s.moveTo(...pts[0]);
  for (const p of pts.slice(1)) s.lineTo(...p);
  s.closePath();
  return new ShapeGeometry(s);
})();

const onTop = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false } as const;
const backMat = new MeshBasicMaterial({ color: '#05231a', opacity: 0.55, ...onTop }); // 밝은 바닥 위에서도 보이게 어두운 테두리
const mats = Array.from({ length: COUNT }, () => new MeshBasicMaterial({ color: AURA, opacity: 1, ...onTop }));

export function ExitArrow() {
  const root = useRef<Group>(null);

  useFrame(() => {
    const g = root.current;
    if (!g) return;
    const p = runtime.player.pos;
    const v = runtime.venue;
    const dx = v.exit - p.x;
    const dz = -v.half - p.z;
    const d = Math.hypot(dx, dz);
    const on = runtime.exitOpen && useGame.getState().phase === 'playing' && d > HIDE_NEAR;
    g.visible = on;
    if (!on) return;
    const t = runtime.clock;
    g.position.set(p.x, p.y + PLAYER.height + ABOVE + Math.sin(t * 3) * 0.05, p.z);
    g.rotation.y = Math.atan2(-dz, dx); // 꺾쇠의 앞(+x)이 문 쪽을 향하게
    // 뒤 꺾쇠부터 앞 꺾쇠로 밝기가 옮겨 가며 문 쪽으로 흐르는 느낌
    mats.forEach((m, i) => {
      const w = 0.5 + 0.5 * Math.sin(t * 6 - i * 1.1);
      m.opacity = 0.35 + 0.65 * w;
    });
  });

  return (
    <group ref={root} visible={false} scale={SIZE}>
      {mats.map((m, i) => (
        <group key={i} position={[(i - (COUNT - 1) / 2) * GAP, 0, 0]} rotation-x={-Math.PI / 2}>
          <mesh geometry={CHEVRON} material={backMat} scale={1.3} renderOrder={11} />
          <mesh geometry={CHEVRON} material={m} renderOrder={12} />
        </group>
      ))}
    </group>
  );
}
