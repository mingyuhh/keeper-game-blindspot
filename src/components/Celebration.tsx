// 탈출 성공 장면 (3초): 매장 밖 밤거리. 활짝 열린 출구에서 주인공이 뛰어나와 멈춰 서서 두 팔을 번쩍 들고 두 번 껑충 뛴다.
// 모은 keeper CCTV 10대가 몸에서 튀어나와 머리 위를 돌고, 꽃가루가 터진다. 결과 화면이 뜬 뒤에도 뒤에서 계속 움직인다.
// 시간 t 는 페이드 아웃이 끝나 이 장면으로 바뀐 순간부터 (runtime.escapeT - EXIT.fadeOut).
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  SpriteMaterial,
  Vector3,
} from 'three';
import { EXIT, ITEM, KEEPER_ORANGE } from '../game/config';
import { createPlayer } from '../game/physics';
import { runtime } from '../game/runtime';
import { ITEM_COUNT, type Venue } from '../game/venues';
import { KEEPER_BANNER_ASPECT, keeperBannerMat } from '../three/keeper';
import { makeSignTexture } from './Arena';
import { AURA, exitSignTex, glowTex, riseTex } from './ExitDoor';
import { Humanoid } from './Humanoid';
import { DomeCamera } from './KeeperItem';
import { THIEF } from './Player';
import { RBox } from './RBox';
import { toyColor, useOutlines } from '../three/toy';

const FACADE_Z = -3.6; // 가게 앞면 (여기에 출구 문간)
const WALK_Y = 0.08; // 보도 윗면 (주인공이 서는 높이)
const WALK_DEPTH = 5.4; // 보도 폭: 가게 앞면부터 주인공이 멈추는 곳 너머까지
const FACADE_H = 3.6;
const DOOR_W = EXIT.width;
const DOOR_H = EXIT.height;
const POST = 0.16;
const PANEL_W = (DOOR_W - POST * 2) / 2;
const START_Z = FACADE_Z + 0.3; // 문간에서 출발해
const STOP_Z = 0.4; // 여기까지 뛰어나와 멈춘다
const RUN = 1.0; // 뛰어나오는 시간
const CHEER_AT = 0.95; // 팔을 들기 시작하는 시각
const HOPS = [1.25, 1.95]; // 환호하며 뛰는 시각
const HOP_T = 0.55;
const HOP_H = 0.7;
const LOOP_FROM = 3.3; // 결과 화면 뒤에서는 1.5초마다 작게 뛴다
const LOOP_EVERY = 1.5;
const DOMES_AT = 1.1; // keeper CCTV 가 튀어나오는 시각
const CONFETTI = 140;
const BURSTS = [1.25, 1.95];
const PALETTE = [KEEPER_ORANGE, AURA, '#ffffff', '#ffd45c', '#ff9fc4', '#86aef5'];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (k: number) => k * k * (3 - 2 * k);
const easeOutBack = (k: number) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;

/** 성공 장면 카메라: 비스듬한 정면에서 주인공 쪽으로 천천히 다가간다 (fov = 세로 시야각°, aspect = 가로/세로) */
export function celebrationCamera(t: number, pos: Vector3, look: Vector3, fov: number, aspect: number) {
  const k = smooth(clamp01(t / EXIT.celebrate));
  pos.set(1.4 * (1 - k), 2.5 - 0.75 * k, 8.2 - 2.4 * k);
  look.set(0, 1.0 + 0.12 * k, -1.0 + 1.2 * k);
  // 세로로 긴 화면(휴대폰)에서도 머리 위를 도는 CCTV 까지 가로로 다 들어오게 뒤로 물러난다 (주인공 좌우 1.9m)
  const tanHalfW = Math.tan(((fov / 2) * Math.PI) / 180) * aspect;
  const dist = pos.distanceTo(look);
  const need = 1.9 / tanHalfW;
  if (need > dist) pos.sub(look).multiplyScalar(need / dist).add(look);
}

/** t 시각의 점프 높이·수직 속도 (공중이 아니면 air = false) */
function hopAt(t: number) {
  let t0 = -1;
  let h = HOP_H;
  for (const s of HOPS) if (t >= s && t < s + HOP_T) t0 = s;
  if (t0 < 0 && t >= LOOP_FROM) {
    const s = LOOP_FROM + Math.floor((t - LOOP_FROM) / LOOP_EVERY) * LOOP_EVERY;
    if (t < s + HOP_T) {
      t0 = s;
      h = 0.45;
    }
  }
  if (t0 < 0) return { y: 0, vy: 0, air: false };
  const s = (t - t0) / HOP_T;
  return { y: 4 * h * s * (1 - s), vy: (4 * h * (1 - 2 * s)) / HOP_T, air: true };
}

const dummy = new Object3D();

export function Celebration({ venue }: { venue: Venue }) {
  const domes = useRef<Group[]>([]);
  const confetti = useRef<InstancedMesh>(null!);
  const glow = useRef<Mesh>(null!);
  const root = useRef<Group>(null);
  useOutlines(root, undefined, [venue]);
  const body = useMemo(() => createPlayer(), []);

  const res = useMemo(() => {
    const signTex = makeSignTexture(venue);
    return {
      signTex,
      sign: new MeshBasicMaterial({ map: signTex, toneMapped: false }),
      wall: new MeshStandardMaterial({ color: toyColor(venue.wall), roughness: 0.92 }),
      frame: new MeshStandardMaterial({ color: toyColor('#2a3248'), roughness: 0.9 }),
      panel: new MeshStandardMaterial({ color: toyColor('#4b5670'), roughness: 0.8 }),
      exitSign: new MeshBasicMaterial({ map: exitSignTex, toneMapped: false }),
      doorway: new MeshBasicMaterial({
        color: AURA,
        alphaMap: riseTex,
        transparent: true,
        opacity: 0.95,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
      }),
      spill: new MeshBasicMaterial({
        color: AURA,
        alphaMap: glowTex,
        transparent: true,
        opacity: 0.55,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      footGlow: new MeshBasicMaterial({
        color: AURA,
        alphaMap: glowTex,
        transparent: true,
        opacity: 0.4,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      bulb: new SpriteMaterial({
        map: glowTex,
        color: '#ffd9a0',
        transparent: true,
        opacity: 0.9,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
      confetti: new MeshBasicMaterial({ side: DoubleSide, toneMapped: false }),
    };
  }, [venue]);

  useEffect(
    () => () => {
      res.signTex.dispose();
      res.sign.dispose();
      res.wall.dispose();
    },
    [res],
  );

  // 꽃가루: 두 번에 나눠 머리 위에서 터진다
  const pieces = useMemo(
    () =>
      Array.from({ length: CONFETTI }, (_, i) => ({
        at: BURSTS[i % BURSTS.length],
        vx: (Math.random() - 0.5) * 5,
        vy: 2.5 + Math.random() * 3.5,
        vz: (Math.random() - 0.3) * 3.2,
        spin: [Math.random() * 9, Math.random() * 9, Math.random() * 9] as const,
        color: PALETTE[i % PALETTE.length],
      })),
    [],
  );
  useEffect(() => {
    const c = new Color();
    pieces.forEach((p, i) => confetti.current.setColorAt(i, c.set(p.color)));
    if (confetti.current.instanceColor) confetti.current.instanceColor.needsUpdate = true;
  }, [pieces]);

  // 주인공 몸 상태를 시간표대로 만든다 (Humanoid 가 매 프레임 읽어 가며 달리기·점프·환호 자세를 그림)
  const source = () => {
    const t = runtime.escapeT - EXIT.fadeOut;
    let z = STOP_Z;
    let vz = 0;
    if (t < RUN) {
      const u = clamp01(t / RUN);
      z = START_Z + (STOP_Z - START_Z) * (1 - (1 - u) ** 2); // 힘차게 뛰어나와 서서히 멈춤
      vz = ((STOP_Z - START_Z) * 2 * (1 - u)) / RUN;
    }
    const hop = hopAt(t);
    if (!body.onGround && !hop.air) body.landImpact = 9;
    body.pos.set(0, WALK_Y + hop.y, z);
    body.vel.set(0, hop.vy, vz);
    body.onGround = !hop.air;
    body.groundY = WALK_Y;
    body.facing = 0; // 카메라(+z) 쪽을 본다
    return { body, visible: true, cheer: t > CHEER_AT ? 1 : 0 };
  };

  useFrame(() => {
    const t = runtime.escapeT - EXIT.fadeOut;
    const p = body.pos;

    // keeper CCTV 10대: 몸에서 튀어나와 머리 위를 돈다
    const e = easeOutBack(clamp01((t - DOMES_AT) / 0.6));
    domes.current.forEach((d, i) => {
      if (!d) return;
      d.visible = t > DOMES_AT;
      const a = (i / ITEM_COUNT) * Math.PI * 2 + t * 1.6;
      const r = 1.2 * e;
      const y = WALK_Y + (p.y - WALK_Y) * 0.6 + ITEM.height * 0.9 + 1.0 * e + Math.sin(t * 3 + i) * 0.08;
      d.position.set(Math.sin(a) * r, y, p.z + Math.cos(a) * r);
      d.rotation.set(0.5, a + t * 2, 0);
      d.scale.setScalar(Math.max(0, 0.5 * e));
    });

    // 꽃가루
    pieces.forEach((pc, i) => {
      const tau = t - pc.at;
      if (tau < 0) {
        dummy.scale.setScalar(0);
      } else {
        const x = (pc.vx * (1 - Math.exp(-1.5 * tau))) / 1.5;
        const zz = STOP_Z + (pc.vz * (1 - Math.exp(-1.5 * tau))) / 1.5;
        let y = 2.0 + pc.vy * tau - 2.6 * tau * tau;
        const landed = y <= WALK_Y + 0.012;
        if (landed) y = WALK_Y + 0.012;
        dummy.position.set(x, y, zz);
        if (landed) dummy.rotation.set(-Math.PI / 2, 0, pc.spin[2]);
        else dummy.rotation.set(pc.spin[0] * tau, pc.spin[1] * tau, pc.spin[2] * tau);
        dummy.scale.setScalar(1);
      }
      dummy.updateMatrix();
      confetti.current.setMatrixAt(i, dummy.matrix);
    });
    confetti.current.instanceMatrix.needsUpdate = true;

    // 발밑 민트빛
    glow.current.position.set(p.x, WALK_Y + 0.02, p.z);
    glow.current.scale.setScalar(1.3 + 0.15 * Math.sin(t * 5));
  });

  const bannerH = 1.4;
  return (
    <group ref={root}>
      {/* 길바닥·보도·연석 */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[80, 80]} />
        <meshStandardMaterial color="#262c3b" roughness={1} />
      </mesh>
      <mesh position={[0, WALK_Y / 2, FACADE_Z + WALK_DEPTH / 2]} receiveShadow>
        <RBox args={[30, WALK_Y, WALK_DEPTH]} />
        <meshStandardMaterial color="#3a4152" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.06, FACADE_Z + WALK_DEPTH + 0.08]}>
        <RBox args={[30, 0.12, 0.15]} />
        <meshStandardMaterial color="#59617a" />
      </mesh>

      {/* 가게 앞면: 출구 문간만 비운 벽 */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (6 + DOOR_W / 4), FACADE_H / 2, FACADE_Z - 0.2]} material={res.wall} receiveShadow>
          <RBox args={[12 - DOOR_W / 2, FACADE_H, 0.4]} />
        </mesh>
      ))}
      <mesh position={[0, (DOOR_H + FACADE_H) / 2, FACADE_Z - 0.2]} material={res.wall}>
        <RBox args={[DOOR_W, FACADE_H - DOOR_H, 0.4]} />
      </mesh>
      {/* 문간 안쪽: 어두운 매장 + 민트빛 */}
      <mesh position={[0, DOOR_H / 2, FACADE_Z - 1.2]}>
        <planeGeometry args={[DOOR_W, DOOR_H]} />
        <meshBasicMaterial color="#0d1a17" />
      </mesh>
      <mesh position={[0, DOOR_H / 2, FACADE_Z - 0.3]} material={res.doorway} renderOrder={3}>
        <planeGeometry args={[DOOR_W - POST * 2, DOOR_H]} />
      </mesh>
      <mesh position={[0, WALK_Y + 0.015, FACADE_Z]} rotation-x={-Math.PI / 2} material={res.spill} renderOrder={3}>
        <circleGeometry args={[2.6, 40, Math.PI, Math.PI]} />
      </mesh>
      {/* 문틀·활짝 열린 문짝(밖으로)·비상구 표지 */}
      {[-1, 1].map((s) => (
        <mesh key={`p${s}`} position={[s * (DOOR_W / 2 - POST / 2), (DOOR_H + 0.2) / 2, FACADE_Z - 0.2]} material={res.frame}>
          <RBox args={[POST, DOOR_H + 0.2, 0.46]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <group key={`d${s}`} position={[s * (DOOR_W / 2 - POST), 0, FACADE_Z]} rotation-y={s * 1.7}>
          <mesh position={[-s * (PANEL_W / 2), DOOR_H / 2, 0]} material={res.panel} castShadow>
            <RBox args={[PANEL_W - 0.02, DOOR_H, 0.06]} />
          </mesh>
        </group>
      ))}
      <group position={[0, DOOR_H + 0.52, FACADE_Z + 0.02]}>
        <mesh material={res.frame}>
          <RBox args={[1.42, 0.5, 0.12]} />
        </mesh>
        <mesh position={[0, 0, 0.065]} material={res.exitSign}>
          <planeGeometry args={[1.3, 0.4]} />
        </mesh>
      </group>
      {/* 매장 간판 */}
      <group position={[0, FACADE_H + 0.75, FACADE_Z - 0.2]}>
        <mesh position={[0, 0, 0.06]} material={res.sign}>
          <planeGeometry args={[4.8, 1.2]} />
        </mesh>
        <mesh>
          <RBox args={[5, 1.4, 0.1]} />
          <meshStandardMaterial color="#2a3248" roughness={0.6} />
        </mesh>
      </group>
      {/* 불 꺼진 쇼윈도 · keeper 배너 */}
      <mesh position={[-4.6, 1.6, FACADE_Z + 0.01]}>
        <planeGeometry args={[3.2, 1.8]} />
        <meshStandardMaterial color="#1b2a44" emissive="#2b4a7a" emissiveIntensity={0.3} roughness={0.2} />
      </mesh>
      <mesh position={[4.6, 1.6, FACADE_Z + 0.01]} material={keeperBannerMat}>
        <planeGeometry args={[bannerH * KEEPER_BANNER_ASPECT, bannerH]} />
      </mesh>
      {/* 가로등 */}
      <group position={[-3.4, WALK_Y, FACADE_Z + WALK_DEPTH - 0.4]}>
        <mesh position={[0, 2.1, 0]}>
          <cylinderGeometry args={[0.06, 0.08, 4.2, 12]} />
          <meshStandardMaterial color="#3d465c" />
        </mesh>
        <mesh position={[0.35, 4.15, 0]}>
          <RBox args={[0.8, 0.08, 0.08]} />
          <meshStandardMaterial color="#3d465c" />
        </mesh>
        <mesh position={[0.7, 4.05, 0]}>
          <sphereGeometry args={[0.13, 16, 10]} />
          <meshBasicMaterial color="#fff1d6" toneMapped={false} />
        </mesh>
        <sprite position={[0.7, 4.05, 0]} scale={2.4} material={res.bulb} />
      </group>

      {/* 주인공 */}
      <Humanoid look={THIEF} source={source} />
      <mesh ref={glow} rotation-x={-Math.PI / 2} material={res.footGlow} renderOrder={2}>
        <circleGeometry args={[1, 32]} />
      </mesh>

      {/* 모은 keeper CCTV 10대 */}
      {Array.from({ length: ITEM_COUNT }, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            if (el) domes.current[i] = el;
          }}
          visible={false}
        >
          <DomeCamera />
        </group>
      ))}

      <instancedMesh ref={confetti} args={[undefined, res.confetti, CONFETTI]} frustumCulled={false}>
        <planeGeometry args={[0.08, 0.12]} />
      </instancedMesh>
    </group>
  );
}
