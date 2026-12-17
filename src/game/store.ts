// React UI 와 공유하는 상태 (zustand)
import { create } from 'zustand';
import { sfx } from './audio';
import { CLEAR_KEY, PREFS_KEY } from './config';
import { clearInput } from './input';
import { loadVenue, resetRun, runtime, type CaughtBy } from './runtime';
import { DIFFICULTIES, ITEM_COUNT, VENUES, type Difficulty, type VenueId } from './venues';

// escape = 출구로 나가 페이드·성공 장면이 재생되는 중 (끝나면 over)
export type Phase = 'menu' | 'playing' | 'paused' | 'escape' | 'over';

interface Toast {
  id: number;
  title: string;
  sub?: string;
  caption?: boolean; // 자막처럼 한 줄 문장을 조금 더 오래 띄움
}

/** 게임이 끝난 이유: CCTV·경비원에게 잡힘, 또는 모두 모아 출구로 탈출 */
export type EndReason = CaughtBy | 'clear';

interface GameState {
  phase: Phase;
  venue: VenueId; // 배경에 그려지는 매장 (picked 가 false 면 아직 사용자가 고르지 않은 기본 배경)
  picked: boolean; // 사용자가 매장을 직접 골랐는지. 처음엔 false 라 고르기 전에는 시작할 수 없다
  difficulty: Difficulty;
  best: number; // 지금 고른 매장·난이도의 최단 클리어 시간 (0 = 없음)
  lastTime: number;
  lastReason: EndReason;
  lastItems: number; // 모은 keeper CCTV 수
  newRecord: boolean;
  celebrate: boolean; // 탈출 성공 장면을 그리는 중 (매장 대신. 페이드 아웃이 끝난 뒤부터 다음 판·메인 전까지)
  muted: boolean;
  toast: Toast | null;
  setVenue: (v: VenueId) => void;
  setDifficulty: (d: Difficulty) => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  escape: () => void;
  showCelebration: () => void;
  finish: (time: number, reason: EndReason) => void;
  toMenu: () => void;
  toggleMute: () => void;
  showToast: (title: string, sub?: string) => void;
  showCaption: (text: string) => void;
}

const bestKey = (v: VenueId, d: Difficulty) => `${CLEAR_KEY}.${v}.${d}`;
const sessionBest = new Map<string, number>(); // 저장소를 쓸 수 없는 환경이면 이번 세션에서만 기록 유지

function loadBest(v: VenueId, d: Difficulty) {
  const key = bestKey(v, d);
  try {
    const n = Number(localStorage.getItem(key));
    if (Number.isFinite(n) && n > 0) return n;
  } catch {
    // 무시
  }
  return sessionBest.get(key) ?? 0;
}

function saveBest(v: VenueId, d: Difficulty, t: number) {
  const key = bestKey(v, d);
  sessionBest.set(key, t);
  try {
    localStorage.setItem(key, String(t));
  } catch {
    // 무시
  }
}

// 난이도만 기억한다. 매장은 매번 사용자가 직접 고른다 (예전 저장값의 venue 는 무시)
interface Prefs {
  difficulty: Difficulty;
}

function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Record<keyof Prefs, string>>;
    const difficulty = p.difficulty && p.difficulty in DIFFICULTIES ? (p.difficulty as Difficulty) : 'normal';
    return { difficulty };
  } catch {
    return { difficulty: 'normal' };
  }
}

function savePrefs(prefs: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // 무시
  }
}

const prefs = loadPrefs();
const BACKDROP: VenueId = 'mart'; // 매장을 고르기 전 메뉴 배경
loadVenue(BACKDROP, prefs.difficulty);

export const useGame = create<GameState>()((set, get) => ({
  phase: 'menu',
  venue: BACKDROP,
  picked: false,
  difficulty: prefs.difficulty,
  best: 0,
  lastTime: 0,
  lastReason: 'cctv',
  lastItems: 0,
  newRecord: false,
  celebrate: false,
  muted: false,
  toast: null,

  setVenue: (venue) => {
    const { phase, difficulty } = get();
    if (phase === 'playing' || phase === 'paused') return;
    if (venue !== get().venue) loadVenue(venue, difficulty);
    set({ venue, picked: true, best: loadBest(venue, difficulty) });
  },
  setDifficulty: (difficulty) => {
    const { phase, venue, picked } = get();
    if (phase === 'playing' || phase === 'paused' || difficulty === get().difficulty) return;
    loadVenue(venue, difficulty);
    savePrefs({ difficulty });
    set({ difficulty, best: picked ? loadBest(venue, difficulty) : 0 });
  },
  start: () => {
    if (get().phase === 'playing' || !get().picked) return; // 매장을 고르기 전에는 시작하지 않음
    resetRun();
    clearInput();
    sfx.unlock();
    sfx.start();
    const { venue, difficulty } = get();
    set({
      phase: 'playing',
      newRecord: false,
      celebrate: false,
      toast: {
        id: performance.now(),
        title: `${VENUES[venue].name} · 난이도 ${DIFFICULTIES[difficulty].label}`,
        sub: `바닥을 클릭하면 그곳으로 이동 · keeper CCTV ${ITEM_COUNT}대를 모두 모은 뒤 출구로 탈출하세요`,
      },
    });
  },
  pause: () => {
    if (get().phase !== 'playing') return;
    clearInput();
    set({ phase: 'paused' });
  },
  resume: () => {
    if (get().phase === 'paused') set({ phase: 'playing' });
  },
  // 출구로 나감: 시간은 여기서 멈추고, 페이드·성공 장면(GameController)이 끝나면 finish(…, 'clear')
  escape: () => {
    if (get().phase !== 'playing') return;
    clearInput();
    set({ phase: 'escape', toast: null });
  },
  showCelebration: () => set({ celebrate: true }),
  finish: (time, reason) => {
    const { best, venue, difficulty } = get();
    // 탈출했을 때만, 더 빨리 탈출했으면 기록
    const isRecord = reason === 'clear' && (best === 0 || time < best);
    if (isRecord) saveBest(venue, difficulty, time);
    set({
      phase: 'over',
      lastTime: time,
      lastReason: reason,
      lastItems: runtime.itemsTaken,
      newRecord: isRecord,
      best: isRecord ? time : best,
      toast: null,
    });
  },
  toMenu: () => {
    resetRun();
    clearInput();
    set({ phase: 'menu', toast: null, celebrate: false });
  },
  toggleMute: () => {
    const muted = !get().muted;
    sfx.setMuted(muted);
    set({ muted });
  },
  showToast: (title, sub) => set({ toast: { id: performance.now(), title, sub } }),
  showCaption: (text) => set({ toast: { id: performance.now(), title: text, caption: true } }),
}));

/** HUD 표시용 값 (게임 루프에서 초당 30회 정도 갱신) */
interface HudState {
  time: number;
  alert: number;
  level: number;
  seen: boolean;
  activeCams: number;
  trackers: number; // 가동 중인 추적 CCTV
  tracking: boolean; // 추적 CCTV가 지금 주인공을 쫓는 중
  guards: number;
  resting: number; // 그중 지쳐서 쉬는 경비원
  /** 가장 가까운 경비원 (10m 이내일 때만): 거리와 주인공 기준 방향 */
  nearGuard: { dist: number; where: string } | null;
  items: number; // 모은 keeper CCTV 수
  /** 아직 남은 keeper CCTV 중 가장 가까운 것: 거리와 주인공 기준 방향 */
  nearItem: { dist: number; where: string } | null;
  /** 출구가 열렸을 때 출구까지 거리와 방향 */
  exit: { dist: number; where: string } | null;
  hide: number; // 그림자 물약 남은 시간 (초)
  speed: number; // 스피드 물약 남은 시간 (초)
  jam: number; // CCTV 교란 남은 시간 (초)
  jammedCams: number; // 지금 꺼져 있는 (가동 중이던) CCTV 수
}

export const useHud = create<HudState>()(() => ({
  time: 0,
  alert: 0,
  level: 1,
  seen: false,
  activeCams: 0,
  trackers: 0,
  tracking: false,
  guards: 0,
  resting: 0,
  nearGuard: null,
  items: 0,
  nearItem: null,
  exit: null,
  hide: 0,
  speed: 0,
  jam: 0,
  jammedCams: 0,
}));
