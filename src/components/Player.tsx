import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Mesh, MeshBasicMaterial } from 'three';
import { PLAYER, SHADOW, SPEED } from '../game/config';
import { runtime } from '../game/runtime';
import { ExitArrow } from './ExitArrow';
import { Humanoid, type HumanoidLook } from './Humanoid';

export const THIEF: HumanoidLook = {
  kind: 'thief',
  shirt: '#86aef5',
  pants: '#3b4460',
  skin: '#f6eadb',
  shoes: '#2a3047',
  hat: '#86aef5',
  runSpeed: PLAYER.speed,
};

/** 물약 효과 세기: 효과 중엔 1, 끝나기 직전엔 깜빡여 곧 풀린다는 걸 알린다 */
function effectAmount(left: number) {
  if (left <= 0) return 0;
  return left < SHADOW.blink && Math.sin(runtime.clock * 30) < 0 ? 0.3 : 1;
}

const source = () => ({
  body: runtime.player,
  visible: true,
  seen: runtime.seenCount > 0,
  shadow: effectAmount(runtime.hideLeft),
  speed: effectAmount(runtime.speedLeft),
});

export function Player() {
  const ring = useRef<Mesh>(null!);
  const goal = useRef<Mesh>(null!);
  // 위에서 내려다보면 키 큰 진열대에 주인공이 가려질 수 있어, 발밑 링은 집기를 뚫고 늘 보이게 그린다
  const ringMat = useMemo(
    () =>
      new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false, depthTest: false }),
    [],
  );
  const goalMat = useMemo(
    () =>
      new MeshBasicMaterial({ color: '#9fdcc8', transparent: true, opacity: 0.9, depthWrite: false, depthTest: false }),
    [],
  );

  useFrame((state) => {
    const p = runtime.player;
    const t = state.clock.elapsedTime;
    const seen = runtime.seenCount > 0;
    // 발밑 표시 링: 감지 판정 기준점(발밑 중심)을 보여준다
    ring.current.position.set(p.pos.x, p.groundY + 0.03, p.pos.z);
    ringMat.color.set(
      seen ? '#ff6b6b' : runtime.hideLeft > 0 ? SHADOW.color : runtime.speedLeft > 0 ? SPEED.color : '#ffffff',
    );
    ring.current.scale.setScalar(1 + (seen ? 0.12 * Math.sin(t * 22) : 0));

    // 클릭한 목표 지점: 찍는 순간 크게 나타났다가 줄어들고, 도착하면 사라진다
    const g = runtime.moveGoal;
    goal.current.visible = !!g;
    if (g) {
      const k = Math.min(1, (runtime.clock - runtime.goalAt) / 0.25);
      goal.current.position.set(g.x, 0.04, g.z);
      goal.current.scale.setScalar(1.8 - 0.8 * k + 0.06 * Math.sin(t * 8));
      goalMat.opacity = 0.9 - 0.35 * k;
    }
  });

  return (
    <>
      <Humanoid look={THIEF} source={source} />
      <ExitArrow />
      <mesh ref={ring} rotation-x={-Math.PI / 2} material={ringMat} renderOrder={10}>
        <ringGeometry args={[0.4, 0.5, 40]} />
      </mesh>
      <mesh ref={goal} rotation-x={-Math.PI / 2} material={goalMat} renderOrder={10} visible={false}>
        <ringGeometry args={[0.22, 0.34, 32]} />
      </mesh>
    </>
  );
}
