// 물약 아이템(보조 아이템): 코르크 마개를 끼운 둥근 유리병. 물약마다 액체 색과 무늬, 빛 색만 다르다.
//  - 그림자 물약: 보랏빛 병 안에 눈만 하얗게 뜬 검은 그림자, 둘레에 그림자 연기
//  - 스피드 물약: 노란 액체에 하얀 번개 무늬, 둘레에 노란 불꽃
// keeper CCTV(주황)와 헷갈리지 않게 각자 색의 빛기둥·바닥 링·후광을 두른다.
// 무늬가 늘 화면(남쪽 위) 쪽을 보도록 병은 돌지 않고 좌우로만 살랑인다. 닿으면 튀어 오르며 사라진다.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  Sprite,
  SpriteMaterial,
} from 'three';
import { ITEM, SHADOW, SPEED } from '../game/config';
import { runtime, type ItemState } from '../game/runtime';
import { BEAM_BOTTOM, BEAM_HEIGHT, beamTex, canvasTex } from './KeeperItem';

const POP = 0.45; // 먹은 뒤 사라지는 시간
const R = 0.2; // 병 몸통 반지름
const LIQUID = 1.05; // 몸통 위에서부터 이 각도(rad)까지는 빈 유리, 그 아래는 액체

interface PotionLook {
  mark: 'eyes' | 'bolt';
  glass: MeshStandardMaterial;
  liquid: MeshStandardMaterial;
  spark: MeshStandardMaterial; // 병 둘레를 도는 연기·불꽃
  glow: SpriteMaterial;
  beam: MeshBasicMaterial;
  ring: MeshBasicMaterial;
}

function glowMat(inner: string, mid: string, outer: string) {
  const tex = canvasTex(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, inner);
    r.addColorStop(0.35, mid);
    r.addColorStop(1, outer);
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
  return new SpriteMaterial({ map: tex, blending: AdditiveBlending, depthWrite: false, transparent: true });
}
function beamMat(color: string) {
  return new MeshBasicMaterial({
    color,
    alphaMap: beamTex,
    transparent: true,
    opacity: 0.34,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
  });
}
const ringMat = (color: string) =>
  new MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false });

const SHADOW_LOOK: PotionLook = {
  mark: 'eyes',
  glass: new MeshStandardMaterial({ color: '#d9ccff', roughness: 0.35, emissive: '#a78bfa', emissiveIntensity: 0.25 }),
  liquid: new MeshStandardMaterial({ color: '#2a1d55', roughness: 0.5, emissive: '#5b3fd6', emissiveIntensity: 0.35 }),
  spark: new MeshStandardMaterial({ color: '#241a45', roughness: 0.8, emissive: '#5b3fd6', emissiveIntensity: 0.3 }),
  glow: glowMat('rgba(200,180,255,0.55)', 'rgba(167,139,250,0.35)', 'rgba(120,80,240,0)'),
  beam: beamMat(SHADOW.color),
  ring: ringMat('#c9b6ff'),
};
const SPEED_LOOK: PotionLook = {
  mark: 'bolt',
  glass: new MeshStandardMaterial({ color: '#fff4cc', roughness: 0.35, emissive: '#ffe04a', emissiveIntensity: 0.2 }),
  liquid: new MeshStandardMaterial({ color: '#ffa800', roughness: 0.45, emissive: '#ff8a00', emissiveIntensity: 0.3 }),
  spark: new MeshStandardMaterial({ color: '#fff1a8', roughness: 0.5, emissive: '#ffd21a', emissiveIntensity: 0.9 }),
  glow: glowMat('rgba(255,240,170,0.35)', 'rgba(255,214,60,0.25)', 'rgba(255,190,0,0)'),
  beam: beamMat(SPEED.color),
  ring: ringMat('#ffeb8a'),
};

const cork = new MeshStandardMaterial({ color: '#c98f5a', roughness: 0.9 });
const white = new MeshBasicMaterial({ color: '#ffffff' });
const shine = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 });

// 번개 무늬 (병 앞면에 붙는 납작한 모양, 높이 약 0.17m)
const BOLT = (() => {
  const s = new Shape();
  const pts: [number, number][] = [
    [0.02, 0.085],
    [-0.045, -0.005],
    [-0.005, -0.005],
    [-0.025, -0.085],
    [0.045, 0.015],
    [0.005, 0.015],
  ];
  s.moveTo(...pts[0]);
  for (const p of pts.slice(1)) s.lineTo(...p);
  s.closePath();
  return new ShapeGeometry(s);
})();

/** 물약 병 (원점 = 몸통 중심, 지름 약 0.4m) */
function PotionModel({ look }: { look: PotionLook }) {
  return (
    <group>
      {/* 몸통 위쪽: 빈 유리 / 아래쪽: 액체 */}
      <mesh castShadow material={look.glass}>
        <sphereGeometry args={[R, 32, 16, 0, Math.PI * 2, 0, LIQUID]} />
      </mesh>
      <mesh castShadow material={look.liquid}>
        <sphereGeometry args={[R, 32, 16, 0, Math.PI * 2, LIQUID, Math.PI - LIQUID]} />
      </mesh>
      {/* 액체 속 무늬 (앞 = +z) */}
      {look.mark === 'eyes' ? (
        [-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.062, -0.02, R - 0.012]} scale={[1, 1.4, 0.55]} material={white}>
            <sphereGeometry args={[0.03, 16, 12]} />
          </mesh>
        ))
      ) : (
        <mesh geometry={BOLT} position={[0, -0.03, R + 0.01]} scale={1.5} material={white} />
      )}
      {/* 유리 반사광 */}
      <mesh position={[-0.1, 0.1, 0.14]} rotation={[0, 0, 0.6]} scale={[0.7, 1.6, 0.4]} material={shine}>
        <sphereGeometry args={[0.03, 12, 8]} />
      </mesh>
      {/* 병목·입구·코르크 */}
      <mesh castShadow position={[0, R + 0.03, 0]} material={look.glass}>
        <cylinderGeometry args={[0.065, 0.08, 0.12, 24]} />
      </mesh>
      <mesh position={[0, R + 0.095, 0]} material={look.glass}>
        <cylinderGeometry args={[0.085, 0.085, 0.03, 24]} />
      </mesh>
      <mesh castShadow position={[0, R + 0.14, 0]} material={cork}>
        <cylinderGeometry args={[0.065, 0.058, 0.08, 20]} />
      </mesh>
    </group>
  );
}

function PotionItem({ item, look, seed }: { item: ItemState; look: PotionLook; seed: number }) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const sparks = useRef<Group>(null);
  const beam = useRef<Mesh>(null);
  const ring = useRef<Mesh>(null);
  const glow = useRef<Sprite>(null);
  const ringMat = useMemo(() => look.ring.clone(), [look]); // 링마다 투명도가 다르게 깜빡임
  const fast = look.mark === 'bolt'; // 스피드 물약은 더 빠르게 살랑이고 불꽃도 빨리 돈다

  useFrame(() => {
    const t = runtime.clock;
    const b = body.current;
    if (!root.current || !b) return;
    const ph = seed;
    let s = 1;
    let lift = 0;
    if (item.taken) {
      const k = (t - item.takenAt) / POP;
      if (k >= 1) {
        root.current.visible = false;
        return;
      }
      s = (1 + 0.6 * Math.sin(k * Math.PI * 0.5)) * (1 - k * k * k);
      lift = k * 1.4;
    }
    root.current.visible = true;
    root.current.position.set(item.x, 0, item.z); // 판마다 자리가 바뀜
    const w = fast ? 1.8 : 1;
    b.position.y = ITEM.height + Math.sin(t * 2.4 * w + ph) * 0.12 + lift;
    b.rotation.set(-0.3, Math.sin(t * 1.6 * w + ph) * 0.45, Math.sin(t * 2.1 * w + ph) * 0.12); // 위에서 내려다보는 화면 쪽으로 무늬가 보이게
    b.scale.setScalar(1.45 * s); // keeper CCTV(지름 약 0.6m)와 비슷한 크기
    if (sparks.current) {
      sparks.current.rotation.y = t * (fast ? 4 : 1.8) + ph;
      sparks.current.children.forEach((c, i) => {
        c.position.y = Math.sin(t * 3 * w + i * 2.1) * 0.08;
        c.scale.setScalar(fast ? 0.55 + 0.35 * Math.abs(Math.sin(t * 7 + i * 1.7)) : 0.75 + 0.3 * Math.sin(t * 4 + i * 1.7));
      });
    }
    if (beam.current) beam.current.visible = !item.taken;
    if (ring.current) {
      ring.current.visible = !item.taken;
      const p = (t * 0.9 * w + ph) % 1;
      ring.current.scale.setScalar(0.8 + p * 0.7);
      ringMat.opacity = 0.75 * (1 - p);
    }
    if (glow.current) glow.current.scale.setScalar(1.05 + Math.sin(t * 3 + ph) * 0.08); // 병 모양이 묻히지 않게 작게
  });

  return (
    <group ref={root} position={[item.x, 0, item.z]}>
      <group ref={body}>
        <PotionModel look={look} />
        <group ref={sparks}>
          {[0, 1, 2].map((i) => (
            <mesh
              key={i}
              position={[Math.sin((i * Math.PI * 2) / 3) * 0.32, 0, Math.cos((i * Math.PI * 2) / 3) * 0.32]}
              material={look.spark}
            >
              <sphereGeometry args={[fast ? 0.04 : 0.055, 14, 10]} />
            </mesh>
          ))}
        </group>
        <sprite ref={glow} material={look.glow} renderOrder={2} />
      </group>
      <mesh ref={beam} position={[0, BEAM_BOTTOM + BEAM_HEIGHT / 2, 0]} material={look.beam} renderOrder={3}>
        <cylinderGeometry args={[0.3, 0.3, BEAM_HEIGHT, 24, 1, true]} />
      </mesh>
      <mesh ref={ring} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} material={ringMat} renderOrder={3}>
        <ringGeometry args={[0.55, 0.68, 48]} />
      </mesh>
    </group>
  );
}

/** 맵에 놓인 물약 전부 (그림자·스피드) */
export function Potions() {
  return (
    <>
      {runtime.shadowPotions.map((it) => (
        <PotionItem key={`shadow-${it.id}`} item={it} look={SHADOW_LOOK} seed={it.id * 2.1 + 0.7} />
      ))}
      {runtime.speedPotions.map((it) => (
        <PotionItem key={`speed-${it.id}`} item={it} look={SPEED_LOOK} seed={it.id * 1.7 + 2.3} />
      ))}
    </>
  );
}
