// 게임 루프: 입력(클릭·끌기·키) → 시뮬레이션(tick) → 효과음·토스트 → 탈출 연출 → 셰이더 uniform → 카메라 → HUD
import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { sfx } from '../game/audio';
import { CAMERA, EXIT, JAMMER, SHADOW, SPEED } from '../game/config';
import { consumeClick, consumeJump, isDown, pointer } from '../game/input';
import { moveTo, runtime, tick } from '../game/runtime';
import { useGame, useHud } from '../game/store';
import { syncCctvUniforms } from '../three/cctvMaterial';
import { celebrationCamera } from './Celebration';

const desired = new Vector3();
const goal = new Vector3();

function axis(pos: string[], neg: string[]) {
  return (pos.some(isDown) ? 1 : 0) - (neg.some(isDown) ? 1 : 0);
}

const ray = new Raycaster();
const ndc = new Vector2();
const floor = new Plane(new Vector3(0, 1, 0), 0); // 바닥 (y = 0)
const hit = new Vector3();

/** 화면 좌표(-1..1)가 가리키는 바닥 지점 */
function floorAt(camera: Parameters<Raycaster['setFromCamera']>[1], x: number, y: number) {
  ndc.set(x, y);
  ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(floor, hit) ? { x: hit.x, z: hit.z } : null;
}

// 탈출 페이드: 화면 전체를 덮는 검은 막(App 의 #escape-fade)의 불투명도를 매 프레임 맞춘다
let fadeEl: HTMLElement | null = null;
let fadeNow = -1;
function setFade(v: number) {
  if (v === fadeNow) return;
  fadeEl ??= document.getElementById('escape-fade');
  if (!fadeEl) return;
  fadeNow = v;
  fadeEl.style.opacity = String(v);
}

// 화면 기준 방향 화살표. 카메라가 늘 북쪽(-z)을 보므로 화면 위 = -z, 오른쪽 = +x
const ARROWS = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
function screenArrow(dx: number, dz: number) {
  const a = Math.atan2(dz, dx); // 0 = 오른쪽, +π/2 = 화면 아래
  return ARROWS[(Math.round(a / (Math.PI / 4)) + 8) % 8];
}

export function GameController() {
  const camera = useThree((s) => s.camera);
  const look = useRef(new Vector3());
  const hudTimer = useRef(0);
  const beepTimer = useRef(0);
  const prevPhase = useRef(useGame.getState().phase);
  const flyIn = useRef(1); // 0→1: 메뉴·게임오버에서 새 판으로 넘어갈 때만 잠깐 날아와 붙는다

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 30);
    const game = useGame.getState();
    const phase = game.phase;
    const playing = phase === 'playing';

    // 클릭: 그 지점까지 길찾기 이동 / 누른 채 끌기: 커서가 가리키는 바닥 쪽으로 곧장
    const click = consumeClick();
    if (playing && click) {
      const at = floorAt(camera, click.x, click.y);
      if (at) moveTo(at.x, at.z);
    }
    const steer = playing && pointer.steering ? floorAt(camera, pointer.x, pointer.y) : null;

    if (phase !== 'paused') {
      const ev = tick(dt, phase, {
        keyX: playing ? axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) : 0,
        keyZ: playing ? axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) : 0,
        steer,
        jump: consumeJump() && playing,
      });

      if (ev.jumped) sfx.jump();
      if (ev.landed > 4) sfx.land();
      if (ev.levelUp) {
        sfx.levelUp();
        game.showToast(
          `LEVEL ${ev.levelUp}`,
          ev.trackersOn
            ? `추적 CCTV 가동! 빨간 빛의 카메라는 당신을 따라옵니다 · 멈추지 마세요`
            : ev.spawned
              ? `keeper CCTV ${ev.spawned}대 추가 가동`
              : '감시 속도가 빨라집니다',
        );
      }
      if (ev.guardWarn) {
        sfx.guard();
        // 경비원은 10초마다 늘어나므로 안내는 첫 출동 때만 띄우고, 이후엔 호루라기·빛기둥·HUD 인원으로 알린다
        if (runtime.guards.filter((g) => g.status !== 'off').length === 1) {
          game.showToast('keeper 경비원 출동!', '10초마다 한 명씩 늘어납니다 · 18초 뛰면 지쳐서 5초 쉽니다');
        }
      }
      if (playing && runtime.seenCount > 0) {
        beepTimer.current -= dt;
        if (beepTimer.current <= 0) {
          sfx.alert(runtime.alert);
          beepTimer.current = 0.32 - 0.22 * runtime.alert;
        }
      } else {
        beepTimer.current = 0;
      }
      if (ev.picked && !ev.opened) {
        sfx.pickup();
        const left = runtime.items.length - runtime.itemsTaken;
        game.showToast(`keeper CCTV ${runtime.itemsTaken}/${runtime.items.length}`, `획득! 남은 CCTV ${left}대`);
      }
      if (ev.speed) {
        sfx.speed();
        game.showToast('스피드 물약!', `${SPEED.duration}초 동안 이동속도가 ${SPEED.mul}배가 됩니다`);
      }
      if (ev.slowed) sfx.slowed();
      if (ev.shadow) {
        sfx.shadow();
        game.showToast('그림자 물약!', `${SHADOW.duration}초 동안 CCTV에 찍히지 않고, 경비원이 모두 멈춥니다`);
      }
      if (ev.unhidden) sfx.unshadow();
      if (ev.jammer) {
        sfx.jam();
        game.showToast(
          'CCTV 교란기!',
          ev.jammedCams > 0
            ? `이 근처를 비추던 CCTV ${ev.jammedCams}대가 ${JAMMER.duration}초 동안 꺼집니다`
            : `지금은 이 근처를 비추는 CCTV가 없습니다 · ${JAMMER.duration}초 안에 켜질 CCTV는 꺼 둡니다`,
        );
      }
      if (ev.unjammed) sfx.unjam();
      if (ev.opened) {
        sfx.win();
        game.showCaption('CCTV를 다 모았습니다. 출구를 찾아 탈출하세요!');
      }
      if (ev.escaped) {
        sfx.escape();
        game.escape();
      } else if (ev.caught) {
        sfx.caught();
        game.finish(runtime.time, ev.caught);
      }
    }

    // 탈출 연출: 게임 화면 페이드 아웃 → 성공 장면으로 바꿔 페이드 인 → 장면 재생 → 결과 화면(finish)
    const now = useGame.getState();
    if (now.phase === 'escape' || now.celebrate) runtime.escapeT += Math.min(delta, 0.1);
    let fade = 0;
    if (now.phase === 'escape') {
      const t = runtime.escapeT;
      if (t < EXIT.fadeOut) {
        fade = t / EXIT.fadeOut;
      } else {
        if (!now.celebrate) now.showCelebration();
        fade = Math.max(0, 1 - (t - EXIT.fadeOut) / EXIT.fadeIn);
        if (t >= EXIT.fadeOut + EXIT.celebrate) now.finish(runtime.time, 'clear'); // 시간은 문을 나선 순간에 멈춰 있음
      }
    }
    setFade(fade);
    const celebrating = useGame.getState().celebrate;

    syncCctvUniforms(runtime.cams, runtime.occluders, runtime.clock);

    // 카메라: 메뉴에서는 맵 전체를 천천히 돌며 보여주고,
    // 플레이 중엔 항상 북쪽(화면 위)을 향한 고정 쿼터뷰로 주인공을 따라 평행 이동만 한다 (회전 없음 → 멀미 완화)
    if (phase !== prevPhase.current) {
      if (phase === 'playing' && (prevPhase.current === 'menu' || prevPhase.current === 'over')) flyIn.current = 0;
      prevPhase.current = phase;
    }
    const p = runtime.player;
    if (celebrating) {
      // 성공 장면: 매장 대신 원점에 차려진 무대를 정면에서 천천히 다가가며 비춘다
      const cam = camera as PerspectiveCamera;
      celebrationCamera(runtime.escapeT - EXIT.fadeOut, desired, goal, cam.fov, cam.aspect);
      camera.position.copy(desired);
      look.current.copy(goal);
    } else if (phase === 'menu') {
      runtime.camYaw += dt * 0.12;
      const dist = runtime.venue.half * 1.55;
      const pitch = 0.8;
      goal.set(0, 0, 0);
      desired.set(
        Math.sin(runtime.camYaw) * Math.cos(pitch) * dist,
        Math.sin(pitch) * dist,
        Math.cos(runtime.camYaw) * Math.cos(pitch) * dist,
      );
      const k = 1 - Math.exp(-2.5 * delta);
      camera.position.lerp(desired, k);
      look.current.lerp(goal, k);
    } else {
      // 점프해도 화면이 출렁이지 않게 높이는 고정, 계산대 위에 올라섰을 때만 살짝 따라간다
      goal.set(p.pos.x, 0.9 + p.groundY * 0.5, p.pos.z);
      const dist = runtime.camDist;
      desired.set(goal.x, goal.y + Math.sin(CAMERA.pitch) * dist, goal.z + Math.cos(CAMERA.pitch) * dist);
      if (flyIn.current < 1) {
        flyIn.current = Math.min(1, flyIn.current + delta / 0.8);
        const k = flyIn.current >= 1 ? 1 : 1 - Math.exp(-8 * delta);
        camera.position.lerp(desired, k);
        look.current.lerp(goal, k);
      } else {
        camera.position.copy(desired);
        look.current.copy(goal);
      }
    }
    camera.lookAt(look.current);

    hudTimer.current -= delta;
    if (hudTimer.current <= 0) {
      hudTimer.current = 1 / 30;
      let near: { dist: number; where: string } | null = null;
      for (const g of runtime.guards) {
        if (g.status !== 'active' || g.restLeft > 0 || runtime.hideLeft > 0) continue; // 쉬거나 그림자 상태로 멈춘 경비원은 경고하지 않음
        const dx = g.body.pos.x - p.pos.x;
        const dz = g.body.pos.z - p.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 10 && (!near || d < near.dist)) near = { dist: d, where: screenArrow(dx, dz) };
      }
      let nearItem: { dist: number; where: string } | null = null;
      for (const it of runtime.items) {
        if (it.taken) continue;
        const dx = it.x - p.pos.x;
        const dz = it.z - p.pos.z;
        const d = Math.hypot(dx, dz);
        if (!nearItem || d < nearItem.dist) nearItem = { dist: d, where: screenArrow(dx, dz) };
      }
      const exit = runtime.exitOpen
        ? (() => {
            const dx = runtime.venue.exit - p.pos.x;
            const dz = -runtime.venue.half - p.pos.z;
            return { dist: Math.hypot(dx, dz), where: screenArrow(dx, dz) };
          })()
        : null;
      useHud.setState({
        time: runtime.time,
        alert: runtime.alert,
        level: runtime.level,
        seen: runtime.seenCount > 0,
        activeCams: runtime.cams.filter((c) => c.status !== 'dormant').length,
        trackers: runtime.cams.filter((c) => c.def.kind === 'tracker' && c.status !== 'dormant').length,
        tracking: runtime.cams.some((c) => c.tracking && c.status === 'active'),
        guards: runtime.guards.filter((g) => g.status === 'active').length,
        resting: runtime.guards.filter((g) => g.status === 'active' && g.restLeft > 0).length,
        nearGuard: near,
        items: runtime.itemsTaken,
        nearItem,
        exit,
        hide: runtime.hideLeft,
        speed: runtime.speedLeft,
        jam: runtime.jamLeft,
        jammedCams: runtime.cams.filter((c) => c.jam > 0 && c.status !== 'dormant').length,
      });
    }
  });

  return null;
}
