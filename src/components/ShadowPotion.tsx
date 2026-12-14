// 그림자 물약(보조 아이템): 둥근 보랏빛 유리병 안에 눈만 하얗게 뜬 검은 그림자가 담겨 있다.
// keeper CCTV(주황)와 헷갈리지 않게 보라 빛기둥·바닥 링·후광을 두르고, 그림자 연기 세 덩이가 병 둘레를 돈다.
// 눈이 늘 화면(남쪽 위) 쪽을 보도록 병은 돌지 않고 좌우로만 살랑인다. 닿으면 튀어 오르며 사라진다.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Sprite, SpriteMaterial } from 'three';
import { ITEM, SHADOW } from '../game/config';
import { runtime, type ItemState } from '../game/runtime';
import { BEAM_BOTTOM, BEAM_HEIGHT, beamTex, canvasTex } from './KeeperItem';

const POP = 0.45; // 먹은 뒤 사라지는 시간
const R = 0.2; // 병 몸통 반지름
const LIQUID = 1.05; // 몸통 위에서부터 이 각도(rad)까지는 빈 유리, 그 아래는 그림자 액체

const glass = new MeshStandardMaterial({ color: '#d9ccff', roughness: 0.35, emissive: '#a78bfa', emissiveIntensity: 0.25 });
const liquid = new MeshStandardMaterial({ color: '#2a1d55', roughness: 0.5, emissive: '#5b3fd6', emissiveIntensity: 0.35 });
const cork = new MeshStandardMaterial({ color: '#c98f5a', roughness: 0.9 });
const eye = new MeshBasicMaterial({ color: '#ffffff' });
const shine = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 });
const wispMat = new MeshStandardMaterial({ color: '#241a45', roughness: 0.8, emissive: '#5b3fd6', emissiveIntensity: 0.3 });

const glowTex = canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(200,180,255,0.55)');
  r.addColorStop(0.35, 'rgba(167,139,250,0.35)');
  r.addColorStop(1, 'rgba(120,80,240,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
});
const glowMat = new SpriteMaterial({ map: glowTex, blending: AdditiveBlending, depthWrite: false, transparent: true });
const beamMat = new MeshBasicMaterial({
  color: SHADOW.color,
  alphaMap: beamTex,
  transparent: true,
  opacity: 0.34,
  blending: AdditiveBlending,
  depthWrite: false,
  side: DoubleSide,
  toneMapped: false,
});
const floorRingMat = new MeshBasicMaterial({ color: '#c9b6ff', transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false });

/** 물약 병 (원점 = 몸통 중심, 지름 약 0.4m) */
export function PotionModel() {
  return (
    <group>
      {/* 몸통 위쪽: 빈 유리 */}
      <mesh castShadow material={glass}>
        <sphereGeometry args={[R, 32, 16, 0, Math.PI * 2, 0, LIQUID]} />
      </mesh>
      {/* 몸통 아래쪽: 그림자 액체 */}
      <mesh castShadow material={liquid}>
        <sphereGeometry args={[R, 32, 16, 0, Math.PI * 2, LIQUID, Math.PI - LIQUID]} />
      </mesh>
      {/* 액체 속 하얀 두 눈 (앞 = +z) */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.062, -0.02, R - 0.012]} scale={[1, 1.4, 0.55]} material={eye}>
          <sphereGeometry args={[0.03, 16, 12]} />
        </mesh>
      ))}
      {/* 유리 반사광 */}
      <mesh position={[-0.1, 0.1, 0.14]} rotation={[0, 0, 0.6]} scale={[0.7, 1.6, 0.4]} material={shine}>
        <sphereGeometry args={[0.03, 12, 8]} />
      </mesh>
      {/* 병목·입구·코르크 */}
      <mesh castShadow position={[0, R + 0.03, 0]} material={glass}>
        <cylinderGeometry args={[0.065, 0.08, 0.12, 24]} />
      </mesh>
      <mesh position={[0, R + 0.095, 0]} material={glass}>
        <cylinderGeometry args={[0.085, 0.085, 0.03, 24]} />
      </mesh>
      <mesh castShadow position={[0, R + 0.14, 0]} material={cork}>
        <cylinderGeometry args={[0.065, 0.058, 0.08, 20]} />
      </mesh>
    </group>
  );
}

export function ShadowPotion({ item }: { item: ItemState }) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const wisps = useRef<Group>(null);
  const beam = useRef<Mesh>(null);
  const ring = useRef<Mesh>(null);
  const glow = useRef<Sprite>(null);
  const ringMat = useMemo(() => floorRingMat.clone(), []);

  useFrame(() => {
    const t = runtime.clock;
    const b = body.current;
    if (!root.current || !b) return;
    const ph = item.id * 2.1 + 0.7;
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
    b.position.y = ITEM.height + Math.sin(t * 2.4 + ph) * 0.12 + lift;
    b.rotation.set(-0.3, Math.sin(t * 1.6 + ph) * 0.45, Math.sin(t * 2.1 + ph) * 0.12); // 위에서 내려다보는 화면 쪽으로 눈이 보이게
    b.scale.setScalar(1.45 * s); // keeper CCTV(지름 약 0.6m)와 비슷한 크기
    if (wisps.current) {
      wisps.current.rotation.y = t * 1.8 + ph;
      wisps.current.children.forEach((w, i) => {
        w.position.y = Math.sin(t * 3 + i * 2.1) * 0.08;
        w.scale.setScalar(0.75 + 0.3 * Math.sin(t * 4 + i * 1.7));
      });
    }
    if (beam.current) beam.current.visible = !item.taken;
    if (ring.current) {
      ring.current.visible = !item.taken;
      const p = (t * 0.9 + ph) % 1;
      ring.current.scale.setScalar(0.8 + p * 0.7);
      ringMat.opacity = 0.75 * (1 - p);
    }
    if (glow.current) glow.current.scale.setScalar(1.05 + Math.sin(t * 3 + ph) * 0.08); // 병 모양이 묻히지 않게 작게
  });

  return (
    <group ref={root} position={[item.x, 0, item.z]}>
      <group ref={body}>
        <PotionModel />
        <group ref={wisps}>
          {[0, 1, 2].map((i) => (
            <mesh
              key={i}
              position={[Math.sin((i * Math.PI * 2) / 3) * 0.32, 0, Math.cos((i * Math.PI * 2) / 3) * 0.32]}
              material={wispMat}
            >
              <sphereGeometry args={[0.055, 14, 10]} />
            </mesh>
          ))}
        </group>
        <sprite ref={glow} material={glowMat} renderOrder={2} />
      </group>
      <mesh ref={beam} position={[0, BEAM_BOTTOM + BEAM_HEIGHT / 2, 0]} material={beamMat} renderOrder={3}>
        <cylinderGeometry args={[0.3, 0.3, BEAM_HEIGHT, 24, 1, true]} />
      </mesh>
      <mesh ref={ring} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} material={ringMat} renderOrder={3}>
        <ringGeometry args={[0.55, 0.68, 48]} />
      </mesh>
    </group>
  );
}

/** 맵에 놓인 그림자 물약 전부 */
export function ShadowPotions() {
  return (
    <>
      {runtime.potions.map((it) => (
        <ShadowPotion key={it.id} item={it} />
      ))}
    </>
  );
}
