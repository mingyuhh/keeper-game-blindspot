import { Canvas } from '@react-three/fiber';
import { useEffect, useRef, type PointerEvent, type WheelEvent } from 'react';
import { Scene } from './components/Scene';
import { sfx } from './game/audio';
import { CAMERA, MOVE } from './game/config';
import { bindKeyboard, pointer, queueClick } from './game/input';
import { runtime } from './game/runtime';
import { useGame } from './game/store';
import { Hud } from './ui/Hud';
import { Overlay } from './ui/Overlay';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** 매장을 고르지 않고 시작하려 하면 매장 선택 상자로 안내 */
const focusVenueSelect = () => document.getElementById('venue-select')?.focus();

export default function App() {
  const muted = useGame((s) => s.muted);
  const toggleMute = useGame((s) => s.toggleMute);
  const press = useRef<{ id: number; x: number; y: number; timer: number } | null>(null);

  useEffect(() => {
    const unbind = bindKeyboard((e) => {
      if (e.repeat) return;
      const g = useGame.getState();
      switch (e.code) {
        case 'Enter':
        case 'NumpadEnter':
          if (g.phase === 'menu' && !g.picked) focusVenueSelect();
          else if (g.phase === 'menu' || g.phase === 'over') g.start();
          else if (g.phase === 'paused') g.resume();
          break;
        case 'Space':
          if (g.phase === 'menu' && !g.picked) focusVenueSelect();
          else if (g.phase === 'menu') g.start();
          break;
        case 'KeyR':
          if (g.phase === 'over') g.start();
          break;
        case 'Escape':
        case 'KeyP':
          if (g.phase === 'playing') g.pause();
          else if (g.phase === 'paused') g.resume();
          break;
        case 'KeyM':
          g.toggleMute();
          break;
      }
    });
    const onVisibility = () => {
      if (document.hidden) useGame.getState().pause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unbind();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // 클릭(왼쪽·오른쪽 모두) = 그 지점까지 길을 찾아 이동
  // 누른 채 끌거나 잠깐 누르고 있으면 = 커서 쪽으로 곧장 따라감 (Space로 계산대를 넘을 수 있음), 떼면 그 지점까지 감
  // 휠 = 줌
  const setPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 2) return;
    sfx.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    setPointer(e);
    pointer.held = true;
    pointer.steering = false;
    queueClick(pointer.x, pointer.y);
    const id = e.pointerId;
    const timer = window.setTimeout(() => {
      if (press.current?.id === id) pointer.steering = true;
    }, MOVE.holdDelay * 1000);
    press.current = { id, x: e.clientX, y: e.clientY, timer };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    setPointer(e);
    if (!pointer.steering && Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE.dragPixels) pointer.steering = true;
  };
  const endPress = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    window.clearTimeout(p.timer);
    if (pointer.steering) queueClick(pointer.x, pointer.y);
    pointer.held = false;
    pointer.steering = false;
    press.current = null;
  };
  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    runtime.camDist = clamp(runtime.camDist + e.deltaY * 0.02, CAMERA.minDist, CAMERA.maxDist);
  };

  return (
    <div className="app">
      <div
        className="stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPress}
        onPointerCancel={endPress}
        onContextMenu={(e) => e.preventDefault()}
        onWheel={onWheel}
      >
        <Canvas
          shadows
          dpr={[1, 1.75]}
          camera={{ fov: 50, near: 0.1, far: 250, position: [0, 22, 30] }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <Scene />
        </Canvas>
      </div>
      <Hud />
      <Overlay />
      {/* 탈출 페이드 (불투명도는 GameController 가 매 프레임 맞춤) */}
      <div id="escape-fade" className="escape-fade" aria-hidden="true" />
      <button
        className="sound-btn"
        onClick={(e) => {
          e.currentTarget.blur();
          sfx.unlock();
          toggleMute();
        }}
        aria-pressed={!muted}
      >
        {muted ? '소리 꺼짐' : '소리 켜짐'} <kbd>M</kbd>
      </button>
    </div>
  );
}
