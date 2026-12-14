// 출구 문: 북쪽 벽에 뚫린 양여닫이 문. 낮게 자른 외벽보다 높아서 멀리서도 문틀과 '출구' 표지가 보인다.
// keeper CCTV 를 모두 모으기 전엔 닫혀 있고(빨간 잠금등·어두운 표지), 다 모으면 밖으로 활짝 열리며
// 민트빛 아우라(문간 빛·빛기둥·바닥 물결·떠오르는 빛 알갱이)가 켜진다.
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
import { EXIT, WALL_THICKNESS } from '../game/config';
import { runtime } from '../game/runtime';
import type { Venue } from '../game/venues';
import { applyCctvTint } from '../three/cctvMaterial';
import { RBox } from './RBox';
import { toyColor } from '../three/toy';

export const AURA = '#7dffcf'; // 출구 아우라 (주황 감시 구역과 헷갈리지 않는 밝은 민트)

const W = EXIT.width;
const H = EXIT.height;
const T = WALL_THICKNESS;
const POST = 0.16; // 문틀 기둥 두께
const PANEL_W = (W - POST * 2) / 2;
const OPEN_ANGLE = 1.7; // 문짝이 밖으로 열리는 각도 (약 97°)
const SPARKS = 14;

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

// 아래가 밝고 위로 갈수록 사라지는 세로 그라데이션 (문간 빛·빛기둥)
export const riseTex = canvasTex(4, 128, (g) => {
  const l = g.createLinearGradient(0, 0, 0, 128);
  l.addColorStop(0, 'rgba(255,255,255,0)');
  l.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  l.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = l;
  g.fillRect(0, 0, 4, 128);
});

// 가운데가 밝은 둥근 빛 (바닥 빛·빛 알갱이)
export const glowTex = canvasTex(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
});

// 비상구 표지: 초록 바탕에 '출구 EXIT'
export const exitSignTex = canvasTex(512, 160, (g) => {
  g.fillStyle = '#0f8a55';
  g.fillRect(0, 0, 512, 160);
  g.strokeStyle = '#e9fff4';
  g.lineWidth = 8;
  g.strokeRect(10, 10, 492, 140);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 72px "IBM Plex Sans KR", sans-serif';
  g.fillText('출구 EXIT', 256, 84);
});

const additive = (color: string, map = riseTex, opacity = 0) =>
  new MeshBasicMaterial({
    color,
    alphaMap: map,
    transparent: true,
    opacity,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
  });

const ease = (k: number) => 1 - (1 - k) ** 3;

export function ExitDoor({ venue }: { venue: Venue }) {
  const left = useRef<Group>(null!);
  const right = useRef<Group>(null!);
  const aura = useRef<Group>(null!);
  const ripples = useRef<Mesh[]>([]);
  const sparks = useRef<Sprite[]>([]);

  const m = useMemo(
    () => ({
      frame: applyCctvTint(new MeshStandardMaterial({ color: toyColor('#2a3248'), roughness: 0.9 })),
      panel: applyCctvTint(new MeshStandardMaterial({ color: toyColor('#4b5670'), roughness: 0.8 })),
      bar: new MeshStandardMaterial({ color: '#c9d1e6', roughness: 0.6, metalness: 0.1 }),
      lamp: new MeshStandardMaterial({ color: '#2a0c0c', emissive: '#ff4040', emissiveIntensity: 1.6 }),
      sign: new MeshBasicMaterial({ map: exitSignTex, color: '#59606e', toneMapped: false }),
      curtain: additive(AURA),
      pillar: additive(AURA),
      floor: additive(AURA, glowTex),
      ripple: [0, 1].map(() => additive(AURA, glowTex)),
      spark: new SpriteMaterial({
        map: glowTex,
        color: AURA,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    }),
    [],
  );

  // 빛 알갱이마다 다른 자리·속도
  const seeds = useMemo(
    () => Array.from({ length: SPARKS }, (_, i) => ({ x: (Math.random() - 0.5) * (W - 0.4), ph: i / SPARKS, sp: 0.35 + Math.random() * 0.3 })),
    [],
  );

  useFrame(() => {
    const t = runtime.clock;
    const o = runtime.exitOpen ? ease(Math.min(1, (t - runtime.exitAt) / EXIT.openTime)) : 0;
    left.current.rotation.y = OPEN_ANGLE * o;
    right.current.rotation.y = -OPEN_ANGLE * o;
    m.lamp.emissive.set(runtime.exitOpen ? AURA : '#ff4040');
    m.sign.color.set(runtime.exitOpen ? '#ffffff' : '#59606e');

    aura.current.visible = o > 0;
    if (o <= 0) return;
    const pulse = 0.85 + 0.15 * Math.sin(t * 4);
    m.curtain.opacity = 0.9 * o * pulse;
    m.pillar.opacity = 0.32 * o * pulse;
    m.floor.opacity = 0.75 * o * pulse;
    ripples.current.forEach((r, i) => {
      if (!r) return;
      const p = (t * 0.7 + i * 0.5) % 1;
      r.scale.setScalar(1 + p * 1.8);
      m.ripple[i].opacity = 0.7 * o * (1 - p);
    });
    m.spark.opacity = o;
    sparks.current.forEach((s, i) => {
      if (!s) return;
      const sd = seeds[i];
      const p = (t * sd.sp + sd.ph) % 1;
      s.position.set(sd.x + Math.sin(t * 2 + i) * 0.08, 0.15 + p * 3.2, 0.3 + (i % 3) * 0.25);
      s.scale.setScalar(0.22 * Math.sin(p * Math.PI));
    });
  });

  // 원점 = 문 가운데의 외벽 안쪽 면 (z 가 음수면 매장 밖)
  return (
    <group position={[venue.exit, 0, -venue.half]}>
      {/* 문틀: 기둥 둘 + 위 가로대 */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (W / 2 - POST / 2), (H + 0.2) / 2, -T / 2]} material={m.frame} castShadow>
          <RBox args={[POST, H + 0.2, T + 0.06]} />
        </mesh>
      ))}
      <mesh position={[0, H + 0.1, -T / 2]} material={m.frame} castShadow>
        <RBox args={[W, 0.2, T + 0.06]} />
      </mesh>
      {/* 잠금등: 닫혀 있으면 빨강, 열리면 민트 */}
      <mesh position={[0, H + 0.1, 0.04]} material={m.lamp}>
        <RBox args={[0.3, 0.08, 0.04]} />
      </mesh>
      {/* 비상구 표지 */}
      <group position={[0, H + 0.52, -T / 2]}>
        <mesh material={m.frame}>
          <RBox args={[1.42, 0.5, 0.12]} />
        </mesh>
        <mesh position={[0, 0, 0.065]} material={m.sign}>
          <planeGeometry args={[1.3, 0.4]} />
        </mesh>
      </group>
      {/* 문짝: 경첩을 축으로 밖(-z)으로 열린다 */}
      {(
        [
          [left, -1],
          [right, 1],
        ] as const
      ).map(([ref, s]) => (
        <group key={s} ref={ref} position={[s * (W / 2 - POST), 0, -T / 2]}>
          <mesh position={[-s * (PANEL_W / 2), H / 2, 0]} material={m.panel} castShadow>
            <RBox args={[PANEL_W - 0.02, H, 0.06]} />
          </mesh>
          {/* 미는 손잡이 (안쪽 면) */}
          <mesh position={[-s * (PANEL_W / 2), 1.0, 0.06]} material={m.bar}>
            <RBox args={[PANEL_W * 0.75, 0.06, 0.05]} />
          </mesh>
        </group>
      ))}
      {/* 아우라 (열린 뒤에만) */}
      <group ref={aura} visible={false}>
        <mesh position={[0, H / 2, -T / 2 - 0.12]} material={m.curtain} renderOrder={3}>
          <planeGeometry args={[W - POST * 2, H]} />
        </mesh>
        <mesh position={[0, 5, -0.2]} material={m.pillar} renderOrder={3}>
          <cylinderGeometry args={[1.3, 1.3, 10, 32, 1, true]} />
        </mesh>
        <mesh position={[0, 0.03, 0]} rotation-x={-Math.PI / 2} material={m.floor} renderOrder={3}>
          <circleGeometry args={[2.4, 40, Math.PI, Math.PI]} />
        </mesh>
        {m.ripple.map((mat, i) => (
          <mesh
            key={i}
            ref={(el) => {
              if (el) ripples.current[i] = el;
            }}
            position={[0, 0.035, 0]}
            rotation-x={-Math.PI / 2}
            material={mat}
            renderOrder={3}
          >
            <ringGeometry args={[0.9, 1.15, 40, 1, Math.PI, Math.PI]} />
          </mesh>
        ))}
        {seeds.map((_, i) => (
          <sprite
            key={i}
            ref={(el) => {
              if (el) sparks.current[i] = el;
            }}
            material={m.spark}
            renderOrder={4}
          />
        ))}
      </group>
    </group>
  );
}
