// keeper 돔 CCTV 아이템(모으기 목표): 흰 하우징 + 회색 keeper 글씨 + 검은 돔 렌즈.
// 멀리서도 찾을 수 있게 주황 빛기둥·바닥 링·후광을 두르고, 둥둥 뜬 채 천천히 돈다. 닿으면 튀어 오르며 사라진다.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
} from 'three';
import { ITEM, KEEPER_ORANGE } from '../game/config';
import { runtime, type ItemState } from '../game/runtime';
import { OUTLINE_FIGURE, useOutlines } from '../three/toy';

const POP = 0.45; // 주운 뒤 사라지는 시간

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// 하우징 옆면: 흰 바탕에 회색 keeper 글씨를 둘레 양쪽에 (어느 쪽에서 봐도 보이게)
const sideTex = canvasTex(1024, 128, (g) => {
  g.fillStyle = '#f3f3f1';
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#5d6066';
  g.font = '600 74px "IBM Plex Sans KR", "Apple SD Gothic Neo", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const x of [256, 768]) g.fillText('keeper', x, 66);
});

const glowTex = canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,170,110,0.95)');
  r.addColorStop(0.35, 'rgba(255,120,40,0.45)');
  r.addColorStop(1, 'rgba(255,92,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
});

// 빛기둥: 아이템 바로 위에서 시작해 위로 갈수록 사라짐 (캔버스 위쪽 = 기둥 위쪽).
// 아이템을 감싸지 않게 해서 흰 하우징·검은 돔 색이 주황으로 물들지 않도록 한다.
const BEAM_BOTTOM = ITEM.height + 0.5;
const BEAM_HEIGHT = 7;
const beamTex = canvasTex(4, 128, (g) => {
  const l = g.createLinearGradient(0, 0, 0, 128);
  l.addColorStop(0, 'rgba(255,255,255,0)');
  l.addColorStop(0.7, 'rgba(255,255,255,0.55)');
  l.addColorStop(0.94, 'rgba(255,255,255,1)');
  l.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = l;
  g.fillRect(0, 0, 4, 128);
});

const white = new MeshStandardMaterial({ color: '#f3f3f1', roughness: 0.45, emissive: '#ffffff', emissiveIntensity: 0.12 });
const sideMat = new MeshStandardMaterial({
  map: sideTex,
  roughness: 0.45,
  emissive: '#ffffff',
  emissiveMap: sideTex,
  emissiveIntensity: 0.12,
});
const ringMat = new MeshStandardMaterial({ color: '#e2e3e3', roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.08 });
const domeMat = new MeshStandardMaterial({ color: '#23272e', roughness: 0.25, metalness: 0.2 });
const lensMat = new MeshStandardMaterial({ color: '#0b0c0f', roughness: 0.15, metalness: 0.3 });
const lensRimMat = new MeshStandardMaterial({ color: '#6b7078', roughness: 0.5, metalness: 0.2 });
const ledMat = new MeshStandardMaterial({ color: '#3a3f47', roughness: 0.3 });
const glowMat = new SpriteMaterial({ map: glowTex, blending: AdditiveBlending, depthWrite: false, transparent: true });
const beamMat = new MeshBasicMaterial({
  color: KEEPER_ORANGE,
  alphaMap: beamTex,
  transparent: true,
  opacity: 0.32,
  blending: AdditiveBlending,
  depthWrite: false,
  side: DoubleSide,
  toneMapped: false,
});
const floorRingMat = new MeshBasicMaterial({
  color: '#ffb880',
  transparent: true,
  opacity: 0.7,
  depthWrite: false,
  toneMapped: false,
});

/** 돔 카메라 본체 (원점 = 하우징 중심, 지름 약 0.6m) */
export function DomeCamera() {
  const root = useRef<Group>(null);
  useOutlines(root, OUTLINE_FIGURE);
  return (
    <group ref={root}>
      {/* 윗 하우징: 옆면에 keeper 글씨 */}
      <mesh castShadow position={[0, 0.06, 0]} material={[sideMat, white, white]}>
        <cylinderGeometry args={[0.27, 0.3, 0.17, 48]} />
      </mesh>
      {/* 아랫 링 */}
      <mesh castShadow position={[0, -0.06, 0]} material={ringMat}>
        <cylinderGeometry args={[0.3, 0.265, 0.07, 48]} />
      </mesh>
      {/* 검은 돔 (아래쪽 반구) */}
      <mesh position={[0, -0.095, 0]} material={domeMat}>
        <sphereGeometry args={[0.235, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
      </mesh>
      {/* 렌즈: 앞쪽 아래를 향함 */}
      <group position={[0, -0.21, 0.1]} rotation={[0.95, 0, 0]}>
        <mesh material={lensRimMat}>
          <cylinderGeometry args={[0.062, 0.062, 0.05, 28]} />
        </mesh>
        <mesh position={[0, -0.028, 0]} material={lensMat}>
          <sphereGeometry args={[0.045, 20, 12]} />
        </mesh>
      </group>
      {/* 적외선 LED 4개 */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * 0.12, -0.17, 0.06 + sz * 0.07]} material={ledMat}>
            <sphereGeometry args={[0.022, 10, 8]} />
          </mesh>
        )),
      )}
    </group>
  );
}

export function KeeperItem({ item }: { item: ItemState }) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const beam = useRef<Mesh>(null);
  const ring = useRef<Mesh>(null);
  const glow = useRef<Sprite>(null);
  const ringMat = useMemo(() => floorRingMat.clone(), []); // 링마다 투명도가 다르게 깜빡임

  useFrame(() => {
    const t = runtime.clock;
    const b = body.current;
    if (!root.current || !b) return;
    const ph = item.id * 1.3; // 아이템마다 박자를 어긋나게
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
    b.position.y = ITEM.height + Math.sin(t * 2.2 + ph) * 0.12 + lift;
    b.rotation.y = t * 1.5 + ph;
    b.scale.setScalar(s);
    if (beam.current) beam.current.visible = !item.taken;
    if (ring.current) {
      ring.current.visible = !item.taken;
      const p = (t * 0.9 + ph) % 1;
      ring.current.scale.setScalar(0.8 + p * 0.7);
      ringMat.opacity = 0.75 * (1 - p);
    }
    if (glow.current) glow.current.scale.setScalar(1.5 + Math.sin(t * 3 + ph) * 0.12);
  });

  return (
    <group ref={root} position={[item.x, 0, item.z]}>
      <group ref={body}>
        {/* 돔이 옆을 보도록 기울여서, 돌 때마다 렌즈와 keeper 글씨가 번갈아 보인다 */}
        <group rotation={[0.55, 0, 0]}>
          <DomeCamera />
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

/** 모으기 목표의 아이템 전부 */
export function KeeperItems() {
  return (
    <>
      {runtime.items.map((it) => (
        <KeeperItem key={it.id} item={it} />
      ))}
    </>
  );
}
