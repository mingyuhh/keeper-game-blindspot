// keeper 경비원: 출동 예고(바닥 링 + 빛기둥) → 등장 → 추격(18초) ⇄ 휴식(5초)
// 머리 위: 말풍선(쫓으며 하는 말), 체력 막대, 흥분 상태 '!'
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import { GUARD, KEEPER_ORANGE } from '../game/config';
import type { GuardState } from '../game/runtime';
import { Humanoid, type HumanoidLook } from './Humanoid';

const GUARD_LOOK: HumanoidLook = {
  kind: 'guard',
  shirt: '#2d3a63',
  pants: '#1f2538',
  skin: '#f0d2b8',
  shoes: '#151925',
  hat: '#22305a',
  runSpeed: GUARD.maxSpeed,
};

function makeAlertTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = KEEPER_ORANGE;
  g.beginPath();
  g.arc(64, 64, 56, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffffff';
  g.fillRect(56, 26, 16, 50);
  g.fillRect(56, 86, 16, 16);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

let alertMat: SpriteMaterial | null = null;
const getAlertMat = () =>
  (alertMat ??= new SpriteMaterial({ map: makeAlertTexture(), depthTest: false, toneMapped: false }));

// 말풍선 텍스처 (문구별로 한 번만 그림)
const BUBBLE_FONT = '600 44px "IBM Plex Sans KR", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const bubbles = new Map<string, { mat: SpriteMaterial; aspect: number }>();
function getBubble(text: string, tired: boolean) {
  const key = `${tired ? 't' : 'c'}:${text}`;
  let b = bubbles.get(key);
  if (b) return b;
  const canvas = document.createElement('canvas');
  let g = canvas.getContext('2d')!;
  g.font = BUBBLE_FONT;
  const tw = Math.ceil(g.measureText(text).width);
  const W = tw + 64;
  const BH = 84;
  const H = BH + 24;
  canvas.width = W;
  canvas.height = H;
  g = canvas.getContext('2d')!;
  const r = 30;
  g.fillStyle = tired ? '#eef4ff' : '#fffaf3';
  g.strokeStyle = tired ? '#8fb7ff' : KEEPER_ORANGE;
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(r + 3, 3);
  g.arcTo(W - 3, 3, W - 3, BH - 3, r);
  g.arcTo(W - 3, BH - 3, 3, BH - 3, r);
  g.lineTo(W / 2 + 14, BH - 3);
  g.lineTo(W / 2, H - 3); // 꼬리
  g.lineTo(W / 2 - 14, BH - 3);
  g.arcTo(3, BH - 3, 3, 3, r);
  g.arcTo(3, 3, W - 3, 3, r);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#1f2638';
  g.font = BUBBLE_FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W / 2, BH / 2 + 2);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  b = {
    mat: new SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }),
    aspect: W / H,
  };
  bubbles.set(key, b);
  return b;
}

const BAR_W = 0.8;
const BAR_H = 0.085;
const right = new Vector3();
const headPos = new Vector3();

export function Guard({ guard }: { guard: GuardState }) {
  const warn = useRef<Group>(null!);
  const ring = useRef<Mesh>(null!);
  const icon = useRef<Sprite>(null!);
  const bubble = useRef<Sprite>(null!);
  const barBg = useRef<Sprite>(null!);
  const barFill = useRef<Sprite>(null!);
  const shown = useRef<{ text: string | null; pop: number }>({ text: null, pop: 0 });
  const mats = useMemo(
    () => ({
      ring: new MeshBasicMaterial({ color: KEEPER_ORANGE, transparent: true, opacity: 0.8, depthWrite: false }),
      beam: new MeshBasicMaterial({
        color: KEEPER_ORANGE,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
      barBg: new SpriteMaterial({ color: '#141a28', transparent: true, opacity: 0.8, depthWrite: false }),
      barFill: new SpriteMaterial({ color: '#9fdcc8', depthWrite: false, toneMapped: false }),
    }),
    [],
  );
  const source = () => ({
    body: guard.body,
    visible: guard.status === 'active',
    rest: guard.status === 'active' && guard.restLeft > 0 ? 1 : 0,
  });

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const w = warn.current;
    w.visible = guard.status === 'warning';
    if (w.visible) {
      w.position.set(guard.spawn[0], 0, guard.spawn[1]);
      const pulse = 0.5 + 0.5 * Math.sin(t * 12);
      ring.current.scale.setScalar(0.6 + guard.warn * 0.8 + pulse * 0.15);
      mats.ring.opacity = 0.5 + pulse * 0.4;
      mats.beam.opacity = 0.12 + pulse * 0.18;
    }

    const active = guard.status === 'active';
    const resting = active && guard.restLeft > 0;
    const p = guard.body.pos;
    // 멀리 있는 경비원의 말풍선도 읽히도록 거리에 따라 조금 키운다
    const ds = Math.min(1.7, Math.max(1, state.camera.position.distanceTo(p) / 9));

    // 체력 막대: 추격 중엔 남은 체력(초록→노랑→빨강), 휴식 중엔 회복(파랑)
    barBg.current.visible = active;
    barFill.current.visible = active;
    if (active) {
      const frac = resting ? 1 - guard.restLeft / GUARD.restDuration : guard.stamina / GUARD.runDuration;
      mats.barFill.color.set(resting ? '#8fb7ff' : frac > 0.5 ? '#9fdcc8' : frac > 0.25 ? '#ffd36e' : '#ff6b6b');
      const y = p.y + (resting ? 1.75 : 2.08);
      headPos.set(p.x, y, p.z);
      barBg.current.position.copy(headPos);
      barBg.current.scale.set((BAR_W + 0.06) * ds, (BAR_H + 0.05) * ds, 1);
      right.setFromMatrixColumn(state.camera.matrixWorld, 0);
      barFill.current.position.copy(headPos).addScaledVector(right, (-BAR_W / 2) * ds);
      barFill.current.scale.set(Math.max(0.001, BAR_W * frac) * ds, BAR_H * ds, 1);
    }

    // 말풍선
    const sh = shown.current;
    const text = active ? guard.speech : null;
    if (text !== sh.text) {
      sh.text = text;
      sh.pop = 0;
      if (text) bubble.current.material = getBubble(text, resting).mat;
    }
    const bs = bubble.current;
    bs.visible = !!text;
    if (text) {
      sh.pop = Math.min(1, sh.pop + delta / 0.15);
      const e = 0.6 + 0.4 * (1 - Math.pow(1 - sh.pop, 3)); // 톡 튀어나오기
      const h = 0.5 * ds * e;
      const { aspect } = getBubble(text, resting);
      bs.scale.set(h * aspect, h, 1);
      bs.position.set(p.x, p.y + (resting ? 1.9 : 2.22) + Math.sin(t * 3) * 0.02, p.z);
    }

    const ic = icon.current;
    ic.visible = active && !resting && guard.alerted && !text;
    if (ic.visible) {
      ic.position.set(p.x, p.y + 2.4 + Math.sin(t * 8) * 0.06, p.z);
    }
  });

  return (
    <>
      <Humanoid look={GUARD_LOOK} source={source} />
      <group ref={warn} visible={false}>
        <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.04} material={mats.ring}>
          <ringGeometry args={[0.7, 0.95, 40]} />
        </mesh>
        <mesh position-y={3} material={mats.beam}>
          <cylinderGeometry args={[0.6, 0.6, 6, 24, 1, true]} />
        </mesh>
      </group>
      <sprite ref={icon} material={getAlertMat()} scale={[0.45, 0.45, 0.45]} renderOrder={5} visible={false} />
      <sprite ref={barBg} material={mats.barBg} renderOrder={5} visible={false} />
      <sprite ref={barFill} material={mats.barFill} center={[0, 0.5]} renderOrder={6} visible={false} />
      <sprite ref={bubble} center={[0.5, 0]} renderOrder={7} visible={false} />
    </>
  );
}
