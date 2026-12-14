// 관절이 있는 사람 모델 + 절차적 달리기 애니메이션 (주인공·경비원 공용)
//  골반 → 허벅지 → 무릎(정강이) → 발 / 몸통 → 어깨(위팔) → 팔꿈치(아래팔) → 손 / 목 → 머리
//  달리기: 다리와 반대쪽 팔이 함께 흔들리고, 앞으로 나오는 다리는 무릎을 접어 들어 올린다.
//  보폭 위상에 맞춰 몸이 두 번 오르내리고, 상체는 앞으로 기울며 어깨가 살짝 비틀린다.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type ReactNode } from 'react';
import { Color, Group, MeshStandardMaterial } from 'three';
import { KEEPER_ORANGE } from '../game/config';
import type { PlayerState } from '../game/physics';
import { KEEPER_LABEL_ASPECT, keeperLabelMat } from '../three/keeper';
import { toyColor } from '../three/toy';
import { RBox } from './RBox';

export interface HumanoidLook {
  kind: 'thief' | 'guard';
  shirt: string;
  pants: string;
  skin: string;
  shoes: string;
  hat: string;
  runSpeed: number; // 이 속도에서 달리기 동작이 최대가 됨
}

export interface HumanoidSource {
  body: PlayerState;
  visible: boolean;
  seen?: boolean; // 감시 구역 안이면 몸이 빨갛게 깜빡임
  rest?: number; // 1이면 지쳐서 무릎에 손을 짚고 헐떡이는 자세
  cheer?: number; // 1이면 두 팔을 번쩍 들고 흔드는 환호 자세 (탈출 성공 장면)
  shadow?: number; // 1이면 그림자 물약을 먹어 온몸이 검은 그림자처럼 (눈가리개만 보랏빛)
  speed?: number; // 1이면 스피드 물약을 먹어 신발이 노랗게 빛남
}

const SHADOW_BODY = new Color('#0b0c14');
const SHADOW_EYES = new Color('#b9a3ff');
const SPEED_SHOES = new Color('#ffd21a');
const BODY_PARTS = ['shirt', 'pants', 'skin', 'shoes', 'hat', 'accent'] as const;

const HIP_Y = 0.89;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function Humanoid({
  look,
  source,
  children,
}: {
  look: HumanoidLook;
  source: () => HumanoidSource;
  children?: ReactNode;
}) {
  const root = useRef<Group>(null!);
  const hips = useRef<Group>(null!);
  const torso = useRef<Group>(null!);
  const head = useRef<Group>(null!);
  const armL = useRef<Group>(null!);
  const armR = useRef<Group>(null!);
  const elbowL = useRef<Group>(null!);
  const elbowR = useRef<Group>(null!);
  const thighL = useRef<Group>(null!);
  const thighR = useRef<Group>(null!);
  const kneeL = useRef<Group>(null!);
  const kneeR = useRef<Group>(null!);
  const footL = useRef<Group>(null!);
  const footR = useRef<Group>(null!);
  const anim = useRef({ phase: 0, k: 0, air: 0, squash: 0, rest: 0, cheer: 0, shadow: 0, speed: 0, prevFacing: 0, init: false });

  const m = useMemo(
    () => ({
      shirt: new MeshStandardMaterial({ color: toyColor(look.shirt), roughness: 0.9 }),
      pants: new MeshStandardMaterial({ color: toyColor(look.pants), roughness: 0.9 }),
      skin: new MeshStandardMaterial({ color: toyColor(look.skin), roughness: 0.9 }),
      shoes: new MeshStandardMaterial({ color: toyColor(look.shoes), roughness: 0.9 }),
      hat: new MeshStandardMaterial({ color: toyColor(look.hat), roughness: 0.9 }),
      accent:
        look.kind === 'guard'
          ? new MeshStandardMaterial({ color: KEEPER_ORANGE, roughness: 0.55 })
          : new MeshStandardMaterial({ color: '#ef9fbe', roughness: 0.6 }),
      glow:
        look.kind === 'guard'
          ? new MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffe08a', emissiveIntensity: 1.6 })
          : new MeshStandardMaterial({ color: '#1b2030', emissive: '#6fe3ff', emissiveIntensity: 0.7, roughness: 0.3 }),
    }),
    [look],
  );
  // 그림자 상태에서 원래 색으로 돌아오기 위한 기준 색
  const base = useMemo(
    () => ({
      ...Object.fromEntries(BODY_PARTS.map((k) => [k, m[k].color.clone()])),
      eyes: m.glow.emissive.clone(),
    }) as Record<(typeof BODY_PARTS)[number] | 'eyes', Color>,
    [m],
  );

  useFrame((state, delta) => {
    const src = source();
    const b = src.body;
    const a = anim.current;
    root.current.visible = src.visible;
    if (!src.visible) {
      a.init = false;
      return;
    }
    const dt = Math.min(delta, 1 / 30);
    const t = state.clock.elapsedTime;
    root.current.position.copy(b.pos);
    root.current.rotation.y = b.facing;

    // 몸 기준 속도
    if (!a.init) {
      a.prevFacing = b.facing;
      a.init = true;
    }
    const turnRate = angleDiff(a.prevFacing, b.facing) / Math.max(dt, 1e-4);
    a.prevFacing = b.facing;
    const fwd = b.vel.x * Math.sin(b.facing) + b.vel.z * Math.cos(b.facing);
    const hs = Math.hypot(b.vel.x, b.vel.z);
    const target = clamp01(Math.max(hs / look.runSpeed, Math.min(0.35, Math.abs(turnRate) * 0.12)));
    a.k += (target - a.k) * (1 - Math.exp(-10 * dt));
    const k = a.k;
    const dir = fwd < -0.3 ? -1 : 1; // 뒷걸음이면 보폭 위상을 거꾸로
    if (b.onGround) a.phase += dt * (hs * 1.35 + Math.abs(turnRate) * 0.9) * dir;
    a.air += ((b.onGround ? 0 : 1) - a.air) * (1 - Math.exp(-14 * dt));
    if (b.landImpact > 0) {
      a.squash = Math.min(1, b.landImpact / 10);
      b.landImpact = 0;
    }
    a.squash = Math.max(0, a.squash - dt * 4);

    // --- 달리기 자세 ---
    const sinP = Math.sin(a.phase);
    const cosP = Math.cos(a.phase);
    const At = 0.12 + 0.78 * k; // 허벅지 진폭
    const Aa = 0.08 + 0.75 * k; // 팔 진폭
    let tL = -At * sinP; // 음수 = 다리가 앞으로
    let tR = At * sinP;
    // 앞으로 나오는(회수하는) 다리의 무릎을 크게 접는다
    let kL = k * (0.18 + 1.25 * Math.max(0, cosP * dir));
    let kR = k * (0.18 + 1.25 * Math.max(0, -cosP * dir));
    let aL = Aa * sinP; // 팔은 같은 쪽 다리와 반대로
    let aR = -Aa * sinP;
    let eL = -(0.3 + 1.0 * k); // 팔꿈치 굽힘
    let eR = eL;
    let spread = 0.1 + 0.06 * k;
    let lean = (0.04 + 0.2 * k) * (dir > 0 ? 1 : -0.4);
    const twist = 0.16 * k * sinP;
    let bob = (0.06 * Math.abs(sinP) - 0.035) * k; // 한 걸음마다 오르내림
    a.rest += ((src.rest ?? 0) - a.rest) * (1 - Math.exp(-5 * dt));
    const pant = Math.sin(t * 7.5); // 거친 숨
    const breath = Math.sin(t * 2.2) * 0.012 * (1 - k) + a.rest * pant * 0.025;

    // --- 공중 자세: 한쪽 무릎을 끌어올리고 팔을 벌림 ---
    const air = a.air;
    if (air > 0.001) {
      const falling = b.vel.y < 0 ? 1 : 0;
      tL = mix(tL, -1.05 + falling * 0.35, air);
      kL = mix(kL, 1.35 - falling * 0.4, air);
      tR = mix(tR, 0.35, air);
      kR = mix(kR, 0.55 + falling * 0.3, air);
      aL = mix(aL, -0.7, air);
      aR = mix(aR, 0.45, air);
      eL = mix(eL, -0.9, air);
      eR = mix(eR, -0.5, air);
      spread = mix(spread, 0.45, air);
      lean = mix(lean, 0.12, air);
      bob = mix(bob, 0, air);
    }

    // --- 휴식 자세: 상체를 숙여 무릎에 손을 짚고 어깨로 숨쉬기 ---
    const r = a.rest;
    if (r > 0.001) {
      tL = mix(tL, -0.5, r);
      tR = mix(tR, -0.42, r);
      kL = mix(kL, 0.9, r);
      kR = mix(kR, 0.82, r);
      aL = mix(aL, -0.62, r);
      aR = mix(aR, -0.58, r);
      eL = mix(eL, -0.15, r);
      eR = mix(eR, -0.15, r);
      spread = mix(spread, 0.2, r);
      lean = mix(lean, 0.72 + pant * 0.05, r);
      bob = mix(bob, -0.085 + pant * 0.012, r);
    }

    // --- 환호 자세: 두 팔을 머리 위로 뻗어 번갈아 흔들고, 가슴을 펴 고개를 든다 (점프 중에도 팔은 위로) ---
    a.cheer += ((src.cheer ?? 0) - a.cheer) * (1 - Math.exp(-9 * dt));
    const c = a.cheer;
    if (c > 0.001) {
      const wave = Math.sin(t * 11) * 0.22;
      aL = mix(aL, -2.75 + wave, c);
      aR = mix(aR, -2.75 - wave, c);
      eL = mix(eL, -0.35, c);
      eR = mix(eR, -0.35, c);
      spread = mix(spread, 0.4, c);
      lean = mix(lean, -0.1, c);
    }

    // --- 착지 충격: 무릎을 굽혀 흡수 ---
    const sq = a.squash;
    tL -= sq * 0.5;
    tR -= sq * 0.5;
    kL += sq * 1.0;
    kR += sq * 1.0;
    bob -= sq * 0.16;
    lean += sq * 0.25;

    hips.current.position.y = HIP_Y + bob;
    hips.current.rotation.y = -twist * 0.5;
    thighL.current.rotation.x = tL;
    thighR.current.rotation.x = tR;
    kneeL.current.rotation.x = kL;
    kneeR.current.rotation.x = kR;
    footL.current.rotation.x = -(tL + kL) * 0.6; // 발바닥이 대체로 땅과 평행하도록
    footR.current.rotation.x = -(tR + kR) * 0.6;
    torso.current.rotation.set(lean, twist, 0);
    torso.current.scale.set(1 + breath, 1 + breath, 1 + breath);
    armL.current.rotation.set(aL, 0, spread);
    armR.current.rotation.set(aR, 0, -spread);
    elbowL.current.rotation.x = eL;
    elbowR.current.rotation.x = eR;
    head.current.rotation.set(-lean * 0.6, -twist * 0.7, 0);

    if (look.kind === 'thief') {
      const target = src.shadow ?? 0;
      if (target !== a.shadow) {
        a.shadow += (target - a.shadow) * Math.min(1, dt * 18);
        if (Math.abs(target - a.shadow) < 0.005) a.shadow = target;
        for (const k of BODY_PARTS) m[k].color.copy(base[k]).lerp(SHADOW_BODY, a.shadow);
        m.glow.emissive.copy(base.eyes).lerp(SHADOW_EYES, a.shadow);
      }
      const speedTarget = src.speed ?? 0;
      if (speedTarget !== a.speed) {
        a.speed += (speedTarget - a.speed) * Math.min(1, dt * 18);
        if (Math.abs(speedTarget - a.speed) < 0.005) a.speed = speedTarget;
        m.shoes.emissive.copy(SPEED_SHOES).multiplyScalar(a.speed * 1.2);
      }
      const pulse = src.seen ? 0.5 + 0.5 * Math.sin(t * 22) : 0;
      m.shirt.emissive.setRGB(pulse * 0.9, pulse * 0.08, pulse * 0.08);
    }
  });

  const guard = look.kind === 'guard';

  const leg = (side: 1 | -1, thigh: typeof thighL, knee: typeof kneeL, foot: typeof footL) => (
    <group ref={thigh} position={[0.11 * side, -0.02, 0]}>
      <mesh position={[0, -0.2, 0]} material={m.pants} castShadow>
        <capsuleGeometry args={[0.085, 0.26, 4, 10]} />
      </mesh>
      <group ref={knee} position={[0, -0.41, 0]}>
        <mesh position={[0, -0.19, 0]} material={m.pants} castShadow>
          <capsuleGeometry args={[0.075, 0.26, 4, 10]} />
        </mesh>
        <group ref={foot} position={[0, -0.39, 0]}>
          <mesh position={[0, -0.03, 0.06]} material={m.shoes} castShadow>
            <RBox args={[0.13, 0.08, 0.27]} />
          </mesh>
        </group>
      </group>
    </group>
  );

  const arm = (side: 1 | -1, shoulder: typeof armL, elbow: typeof elbowL, hand?: ReactNode) => (
    <group ref={shoulder} position={[0.27 * side, 0.48, 0]}>
      <mesh position={[0, -0.14, 0]} material={m.shirt} castShadow>
        <capsuleGeometry args={[0.07, 0.2, 4, 10]} />
      </mesh>
      <group ref={elbow} position={[0, -0.29, 0]}>
        <mesh position={[0, -0.13, 0]} material={guard ? m.shirt : m.skin} castShadow>
          <capsuleGeometry args={[0.06, 0.18, 4, 10]} />
        </mesh>
        <mesh position={[0, -0.28, 0]} material={m.skin}>
          <sphereGeometry args={[0.065, 12, 10]} />
        </mesh>
        {hand}
      </group>
    </group>
  );

  // 경비원 오른손의 손전등
  const flashlight = guard ? (
    <group position={[0, -0.3, 0.08]} rotation-x={Math.PI / 2}>
      <mesh material={m.hat}>
        <cylinderGeometry args={[0.035, 0.03, 0.22, 10]} />
      </mesh>
      <mesh position={[0, 0.115, 0]} material={m.glow}>
        <cylinderGeometry args={[0.045, 0.045, 0.02, 12]} />
      </mesh>
    </group>
  ) : undefined;

  const labelW = 0.34;

  return (
    <group ref={root}>
      <group ref={hips} position={[0, HIP_Y, 0]}>
        <mesh position={[0, 0.02, 0]} material={m.pants} castShadow>
          <RBox args={[0.34, 0.18, 0.22]} />
        </mesh>
        {leg(1, thighL, kneeL, footL)}
        {leg(-1, thighR, kneeR, footR)}

        <group ref={torso} position={[0, 0.06, 0]}>
          <mesh position={[0, 0.3, 0]} material={m.shirt} castShadow>
            <capsuleGeometry args={[0.2, 0.2, 6, 14]} />
          </mesh>
          {guard ? (
            <>
              {/* keeper 조끼 + 등판 로고 */}
              <mesh position={[0, 0.32, 0]} material={m.accent} castShadow>
                <RBox args={[0.44, 0.4, 0.42]} />
              </mesh>
              <mesh position={[0, 0.36, -0.212]} rotation-y={Math.PI} material={keeperLabelMat}>
                <planeGeometry args={[labelW, labelW / KEEPER_LABEL_ASPECT]} />
              </mesh>
              <mesh position={[0.1, 0.44, 0.212]} material={keeperLabelMat}>
                <planeGeometry args={[0.15, 0.15 / KEEPER_LABEL_ASPECT]} />
              </mesh>
            </>
          ) : (
            <mesh position={[0, 0.34, -0.24]} material={m.accent} castShadow>
              <RBox args={[0.32, 0.36, 0.16]} />
            </mesh>
          )}
          <mesh position={[0, 0.62, 0]} material={m.skin}>
            <cylinderGeometry args={[0.07, 0.08, 0.12, 10]} />
          </mesh>
          <group ref={head} position={[0, 0.78, 0]}>
            <mesh material={m.skin} castShadow>
              <sphereGeometry args={[0.19, 20, 16]} />
            </mesh>
            {guard ? (
              <>
                {/* 모자 + 챙 + 주황 띠 */}
                <mesh position={[0, 0.1, 0]} material={m.hat}>
                  <cylinderGeometry args={[0.195, 0.2, 0.12, 18]} />
                </mesh>
                <mesh position={[0, 0.045, 0]} material={m.accent}>
                  <cylinderGeometry args={[0.202, 0.202, 0.03, 18]} />
                </mesh>
                <mesh position={[0, 0.05, 0.19]} material={m.hat}>
                  <RBox args={[0.26, 0.025, 0.16]} />
                </mesh>
              </>
            ) : (
              <>
                {/* 비니 + 눈가리개 */}
                <mesh position={[0, 0.02, -0.005]} material={m.hat}>
                  <sphereGeometry args={[0.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
                </mesh>
                <mesh position={[0, -0.01, 0.15]} material={m.glow}>
                  <RBox args={[0.3, 0.08, 0.08]} />
                </mesh>
              </>
            )}
            {children}
          </group>
          {arm(1, armL, elbowL)}
          {arm(-1, armR, elbowR, flashlight)}
        </group>
      </group>
    </group>
  );
}
