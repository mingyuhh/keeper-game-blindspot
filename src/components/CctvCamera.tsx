// keeper CCTV 모델 4종 + 시야 원뿔
//  sweep   : 벽 기둥에 달린 박스형, 좌우 왕복
//  spin    : 천장에 매달린 돔형, 360도 회전
//  rail    : 천장 레일을 따라 왕복하는 카메라
//  tracker : 모서리 기둥의 PTZ (주황 몸체). 파스텔 빨강 빛으로 주인공을 따라오고, 바닥에 조준 표시가 뜬다
// CCTV 교란기로 꺼진 동안은 표시등이 지직거리고 머리 위에 「신호 없음」 표시가 뜬다
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Group, Mesh, MeshBasicMaterial, Sprite, SpriteMaterial, Vector3 } from 'three';
import { JAMMER, KEEPER_ORANGE, TRACK_COLOR, TRACK_HOT_COLOR, ZONE_COLOR, ZONE_HOT_COLOR } from '../game/config';
import type { CamState } from '../game/runtime';
import { CONE_GEOMETRY, createConeMaterial } from '../three/cctvMaterial';
import { KEEPER_LABEL_ASPECT, keeperLabelMat } from '../three/keeper';
import { canvasTex } from './KeeperItem';
import { RBox } from './RBox';

const DOWN = new Vector3(0, -1, 0);
const tmp = new Vector3();
const SHELL = '#e8ecf4';
const TRIM = '#c9d1e0';
const GLASS = '#1d2438';
const CEILING = 5.0; // 보이지 않는 천장 높이 (돔·레일을 매다는 기준)

// 「신호 없음」 표시: 남색 동그라미 안에 하얀 카메라, 하늘색 빗금
const noSignalTex = canvasTex(128, 128, (g) => {
  g.fillStyle = 'rgba(11, 26, 44, 0.92)';
  g.beginPath();
  g.arc(64, 64, 58, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = JAMMER.color;
  g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(28, 48, 50, 34, 7);
  g.fill();
  g.beginPath();
  g.moveTo(76, 60);
  g.lineTo(100, 48);
  g.lineTo(100, 82);
  g.lineTo(76, 70);
  g.closePath();
  g.fill();
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(11, 26, 44, 1)';
  g.lineWidth = 18;
  g.beginPath();
  g.moveTo(32, 98);
  g.lineTo(96, 32);
  g.stroke();
  g.strokeStyle = JAMMER.color;
  g.lineWidth = 9;
  g.stroke();
});

function Label({ w, p, r }: { w: number; p: [number, number, number]; r: [number, number, number] }) {
  return (
    <mesh position={p} rotation={r} material={keeperLabelMat}>
      <planeGeometry args={[w, w / KEEPER_LABEL_ASPECT]} />
    </mesh>
  );
}

export function CctvCamera({ cam }: { cam: CamState }) {
  const d = cam.def;
  const base = d.kind === 'tracker' ? TRACK_COLOR : ZONE_COLOR;
  const hotC = d.kind === 'tracker' ? TRACK_HOT_COLOR : ZONE_HOT_COLOR;
  const head = useRef<Group>(null!);
  const lens = useRef<Group>(null);
  const cone = useRef<Mesh>(null!);
  const reticle = useRef<Mesh>(null);
  const ledMat = useMemo(() => new MeshBasicMaterial({ color: '#3a3f4f' }), []);
  const reticleMat = useMemo(
    () => new MeshBasicMaterial({ color: '#ff6f7d', transparent: true, opacity: 0, depthWrite: false }),
    [],
  );
  const coneMat = useMemo(() => createConeMaterial(), []);
  const badge = useRef<Sprite>(null);
  const badgeMat = useMemo(
    () => new SpriteMaterial({ map: noSignalTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }),
    [],
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const h = head.current;
    h.position.copy(cam.pos);
    if (d.kind === 'sweep' || d.kind === 'tracker') {
      h.lookAt(tmp.copy(cam.pos).add(cam.dir));
    } else if (lens.current) {
      // 돔·레일: 몸체는 고정, 안쪽 렌즈만 시선 방향으로
      lens.current.lookAt(tmp.copy(cam.pos).add(cam.dir));
    }

    const c = cone.current;
    c.visible = cam.alpha > 0.01;
    if (c.visible) {
      c.position.copy(cam.pos);
      c.quaternion.setFromUnitVectors(DOWN, cam.dir);
      const r = cam.range * Math.tan(cam.half);
      c.scale.set(r, cam.range, r);
      const hot = cam.hot;
      coneMat.uniforms.uOpacity.value = 0.16 * cam.alpha * (1 + hot * 0.7);
      (coneMat.uniforms.uColor.value as Vector3).set(
        base[0] + (hotC[0] - base[0]) * hot,
        base[1] + (hotC[1] - base[1]) * hot,
        base[2] + (hotC[2] - base[2]) * hot,
      );
    }

    // 추적 CCTV 조준 표시: 주인공을 쫓는 동안 바닥에 깜빡이는 링
    const rt = reticle.current;
    if (rt) {
      const on = cam.tracking && cam.status === 'active';
      reticleMat.opacity += ((on ? 0.85 : 0) - reticleMat.opacity) * 0.2;
      rt.visible = reticleMat.opacity > 0.02;
      rt.position.set(cam.aimX, 0.04, cam.aimZ);
      const s = 1 + 0.12 * Math.sin(t * 9);
      rt.scale.set(s, s, s);
      rt.rotation.z = t * 1.5;
    }

    // 교란기로 꺼짐: 머리 위 「신호 없음」 표시 (지직거리며 흔들리고, 다시 켜지기 직전엔 감시 구역과 함께 깜빡임)
    const jammed = cam.jam > 0 && cam.status !== 'dormant';
    const bd = badge.current;
    if (bd) {
      bd.visible = jammed;
      if (jammed) {
        const glitch = Math.sin(t * 41) * Math.sin(t * 17) > 0.55;
        bd.position.set(cam.pos.x + (glitch ? 0.06 : 0), cam.pos.y + 0.85, cam.pos.z);
        badgeMat.opacity = cam.jam < JAMMER.blink ? (Math.sin(cam.jam * Math.PI * 12) > 0 ? 1 : 0.25) : glitch ? 0.6 : 1;
      }
    }

    // 상태 표시등: 꺼짐(회색) / 교란(하늘색 지직) / 가동 중(노랑 깜빡임) / 감시(빨강) / 추적 중(주황 깜빡임) / 포착(빨강 빠른 깜빡임)
    if (cam.status === 'dormant') ledMat.color.set('#3a3f4f');
    else if (jammed) ledMat.color.set(Math.sin(t * 37) + Math.sin(t * 23) > 0.6 ? JAMMER.color : '#1a2230');
    else if (cam.status === 'boot') ledMat.color.set(Math.sin(t * 18) > 0 ? '#ffd36e' : '#4a3f22');
    else if (cam.hot > 0.4) ledMat.color.set(Math.sin(t * 26) > 0 ? '#ff3d3d' : '#ffe1e1');
    else if (cam.tracking) ledMat.color.set(Math.sin(t * 14) > 0 ? '#ff8a3d' : '#5a2a10');
    else ledMat.color.set('#ff6161');
  });

  const mount = (() => {
    switch (d.kind) {
      case 'sweep':
      case 'tracker': {
        // 외벽 밖 기둥 + 매장 쪽으로 뻗은 팔
        const poleH = d.height - 0.2;
        return (
          <>
            <mesh position={[d.pole[0], poleH / 2, d.pole[1]]} castShadow>
              <cylinderGeometry args={[0.09, 0.13, poleH, 12]} />
              <meshStandardMaterial color={TRIM} roughness={0.5} metalness={0.1} />
            </mesh>
            <mesh position={[d.pole[0], d.height - 0.45, d.pole[1]]}>
              <cylinderGeometry args={[0.13, 0.13, 0.22, 12]} />
              <meshStandardMaterial color={KEEPER_ORANGE} roughness={0.5} />
            </mesh>
            <mesh
              position={[d.pole[0] + Math.sin(d.baseYaw) * 0.4, d.height - 0.2, d.pole[1] + Math.cos(d.baseYaw) * 0.4]}
              rotation-y={d.baseYaw}
              castShadow
            >
              <RBox args={[0.12, 0.12, 0.8]} />
              <meshStandardMaterial color={TRIM} roughness={0.5} metalness={0.1} />
            </mesh>
          </>
        );
      }
      case 'spin': {
        const rodH = CEILING - d.height - 0.1;
        return (
          <>
            <mesh position={[d.pole[0], d.height + 0.1 + rodH / 2, d.pole[1]]}>
              <cylinderGeometry args={[0.04, 0.04, rodH, 8]} />
              <meshStandardMaterial color={TRIM} metalness={0.1} />
            </mesh>
            <mesh position={[d.pole[0], CEILING, d.pole[1]]}>
              <cylinderGeometry args={[0.3, 0.3, 0.06, 20]} />
              <meshStandardMaterial color={TRIM} />
            </mesh>
          </>
        );
      }
      case 'rail': {
        const dx = d.end[0] - d.pole[0];
        const dz = d.end[1] - d.pole[1];
        const len = Math.hypot(dx, dz) + 1.2;
        const yaw = Math.atan2(dx, dz);
        const y = d.height + 0.32;
        return (
          <>
            <mesh
              position={[(d.pole[0] + d.end[0]) / 2, y, (d.pole[1] + d.end[1]) / 2]}
              rotation-y={yaw}
              castShadow
            >
              <RBox args={[0.16, 0.1, len]} />
              <meshStandardMaterial color={TRIM} metalness={0.1} roughness={0.4} />
            </mesh>
            {[d.pole, d.end].map(([x, z], i) => (
              <mesh key={i} position={[x, (y + CEILING) / 2, z]}>
                <cylinderGeometry args={[0.035, 0.035, CEILING - y, 8]} />
                <meshStandardMaterial color={TRIM} />
              </mesh>
            ))}
          </>
        );
      }
    }
  })();

  const body = (() => {
    switch (d.kind) {
      case 'sweep':
        return (
          <>
            <mesh position={[0, 0, 0.05]} castShadow>
              <RBox args={[0.42, 0.38, 0.85]} />
              <meshStandardMaterial color={SHELL} roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.23, 0.12]}>
              <RBox args={[0.52, 0.06, 0.98]} />
              <meshStandardMaterial color={TRIM} roughness={0.5} />
            </mesh>
            <Label w={0.62} p={[0.212, 0, 0.05]} r={[0, Math.PI / 2, 0]} />
            <Label w={0.62} p={[-0.212, 0, 0.05]} r={[0, -Math.PI / 2, 0]} />
            <mesh position={[0, 0, 0.52]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.15, 0.15, 0.12, 20]} />
              <meshStandardMaterial color={GLASS} roughness={0.2} />
            </mesh>
            <mesh position={[0.14, 0.12, 0.48]} material={ledMat}>
              <sphereGeometry args={[0.045, 10, 8]} />
            </mesh>
          </>
        );
      case 'tracker':
        // PTZ: 주황 몸체로 다른 카메라와 구분
        return (
          <>
            <mesh castShadow>
              <sphereGeometry args={[0.3, 20, 14]} />
              <meshStandardMaterial color={KEEPER_ORANGE} roughness={0.45} />
            </mesh>
            <mesh position={[0, 0, 0.3]} castShadow>
              <RBox args={[0.34, 0.3, 0.42]} />
              <meshStandardMaterial color={SHELL} roughness={0.4} />
            </mesh>
            <Label w={0.4} p={[0.171, 0, 0.3]} r={[0, Math.PI / 2, 0]} />
            <Label w={0.4} p={[-0.171, 0, 0.3]} r={[0, -Math.PI / 2, 0]} />
            <mesh position={[0, 0, 0.53]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.12, 0.12, 0.06, 20]} />
              <meshStandardMaterial color={GLASS} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0.2, 0.36]} material={ledMat}>
              <sphereGeometry args={[0.05, 10, 8]} />
            </mesh>
          </>
        );
      case 'spin':
      case 'rail':
        // 사각 하우징 + 아래 유리 돔 + 안에서 도는 렌즈
        return (
          <>
            <mesh position={[0, 0.2, 0]} castShadow>
              <RBox args={[0.56, 0.2, 0.56]} />
              <meshStandardMaterial color={SHELL} roughness={0.4} />
            </mesh>
            <Label w={0.5} p={[0, 0.2, 0.281]} r={[0, 0, 0]} />
            <Label w={0.5} p={[0, 0.2, -0.281]} r={[0, Math.PI, 0]} />
            <Label w={0.5} p={[0.281, 0.2, 0]} r={[0, Math.PI / 2, 0]} />
            <Label w={0.5} p={[-0.281, 0.2, 0]} r={[0, -Math.PI / 2, 0]} />
            <mesh position={[0, 0.1, 0]} rotation-x={Math.PI}>
              <sphereGeometry args={[0.24, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color={GLASS} roughness={0.15} transparent opacity={0.85} />
            </mesh>
            <group ref={lens} position={[0, 0, 0]}>
              <mesh position={[0, 0, 0.06]} rotation-x={Math.PI / 2}>
                <cylinderGeometry args={[0.07, 0.07, 0.14, 12]} />
                <meshStandardMaterial color="#0d1220" />
              </mesh>
            </group>
            <mesh position={[0.22, 0.32, 0.22]} material={ledMat}>
              <sphereGeometry args={[0.045, 10, 8]} />
            </mesh>
          </>
        );
    }
  })();

  return (
    <>
      {mount}
      <group ref={head}>{body}</group>
      {d.kind === 'tracker' && (
        <mesh ref={reticle} rotation-x={-Math.PI / 2} material={reticleMat} renderOrder={3}>
          <ringGeometry args={[0.55, 0.75, 32, 1, 0, Math.PI * 1.6]} />
        </mesh>
      )}
      <mesh ref={cone} geometry={CONE_GEOMETRY} material={coneMat} frustumCulled={false} renderOrder={2} />
      <sprite ref={badge} visible={false} scale={0.8} material={badgeMat} renderOrder={10} />
    </>
  );
}
