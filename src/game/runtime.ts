// 매 프레임 바뀌는 게임 상태(React 상태가 아닌 가변 객체)와 한 프레임 진행 로직.
import { Vector3 } from 'three';
import {
  ALERT,
  BOOT_DURATION,
  CAMERA,
  CAM_ZONE_SCALE,
  EXIT,
  GUARD,
  ITEM,
  JAMMER,
  LEVEL_DURATION,
  MAX_CAMS,
  MAX_SPEED_MUL,
  MOVE,
  PLAYER,
  SHADOW,
  SPEED,
  SPEED_PER_LEVEL,
  TRACKER,
} from './config';
import { buildNav, clearLine, findPath, nearestFree, reachableFree } from './nav';
import { createPlayer, lerpAngle, resetPlayer, setWorldHalf, stepPlayer, type PlayerState } from './physics';
import type { Phase } from './store';
import {
  DIFFICULTIES,
  ITEM_COUNT,
  VENUES,
  type Box,
  type CamDef,
  type Circle,
  type Difficulty,
  type Venue,
  type VenueId,
} from './venues';

export type CamStatus = 'dormant' | 'boot' | 'active';

export interface CamState {
  def: CamDef;
  status: CamStatus;
  boot: number; // 0..1 가동 진행도
  phaseAcc: number; // 누적 위상 (속도가 바뀌어도 튀지 않도록 적분)
  pos: Vector3; // 렌즈 위치
  dir: Vector3; // 시선 방향 (단위 벡터)
  half: number;
  range: number;
  alpha: number; // 감시 구역 표시 강도
  hot: number; // 주인공 포착 연출 0..1
  seeing: boolean;
  // 추적 CCTV 전용: 바닥 조준점, 마지막으로 본 주인공 위치, 놓친 뒤 지난 시간
  aimX: number;
  aimZ: number;
  lastX: number;
  lastZ: number;
  lost: number;
  react: number; // 발견 직후 반응 지연 남은 시간
  tracking: boolean;
  jam: number; // CCTV 교란기로 꺼져 있는 남은 시간 (0보다 크면 감지 안 함)
}

export type GuardStatus = 'off' | 'warning' | 'active';

export interface GuardState {
  id: number;
  spawnAt: number; // 출동 시각 (경과 시간 기준, 10초 간격. 출구가 열리면 3초 간격으로 앞당김)
  status: GuardStatus;
  warn: number; // 출동 예고 진행도 0..1
  spawn: [number, number];
  body: PlayerState; // 이동·충돌은 주인공과 같은 물리를 쓴다 (점프만 못 함)
  path: { x: number; z: number }[];
  pathIdx: number;
  repath: number;
  alerted: boolean;
  stamina: number; // 남은 추격 시간 (0이 되면 휴식)
  restLeft: number; // 남은 휴식 시간 (0보다 크면 쉬는 중)
  speech: string | null; // 머리 위 말풍선
  lastLine: string; // 같은 말을 연달아 하지 않도록
  speechLeft: number;
  nextSpeech: number;
}

// 경비원 대사
const CHASE_LINES = [
  '거기 서!',
  '꼼짝 마!',
  '어딜 도망가!',
  '멈춰! 도망가지 마!',
  '이번엔 안 놓친다!',
  '손 들고 나와!',
  '사각지대로 숨어도 소용없어!',
  '영업 끝났다고!',
  '잡히기만 해 봐!',
];
const ALERT_LINES = ['저기다! CCTV에 찍혔어!', 'keeper 알림 떴다!', '화면에 다 나왔어!'];
const TIRED_LINES = ['헉… 헉… 잠깐만…', '숨 좀 돌리고…', '너무 빨라… 헉헉'];
const RESUME_LINES = ['다시 간다!', '이제 쉬었다!', '기다려라!'];
const STOLEN_LINES = ['CCTV 내려놔!', '그거 우리 매장 거야!', 'keeper 카메라 돌려줘!']; // CCTV를 하나라도 주운 뒤
const LOST_LINES = ['어? 어디 갔지?', '방금 여기 있었는데…', '사라졌어!', '뭐야, 안 보여!']; // 그림자 물약을 먹은 순간

/** 주인공이 CCTV를 주운 뒤엔 쫓으며 하는 말에 '도둑' 대사가 섞인다 */
const chaseLines = () => (runtime.itemsTaken > 0 && Math.random() < 0.4 ? STOLEN_LINES : CHASE_LINES);

/** keeper CCTV 아이템 (모두 모으면 출구가 열림) */
export interface ItemState {
  id: number;
  x: number;
  z: number;
  taken: boolean;
  takenAt: number; // 주운 순간의 clock (사라지는 연출용)
}

export type CaughtBy = 'cctv' | 'guard';

const ARM = 0.8; // 벽 기둥에서 카메라 헤드까지 거리
const NO_CIRCLES: Circle[] = [];
const LOST_GRACE = 1.2; // 추적 CCTV가 주인공을 놓친 뒤 마지막 위치를 계속 비추는 시간

const makeCam = (def: CamDef): CamState => ({
  def,
  status: 'dormant',
  boot: 0,
  phaseAcc: def.phase,
  pos: new Vector3(),
  dir: new Vector3(0, -1, 0),
  half: def.half,
  range: def.range,
  alpha: 0,
  hot: 0,
  seeing: false,
  aimX: 0,
  aimZ: 0,
  lastX: 0,
  lastZ: 0,
  lost: 99,
  react: 0,
  tracking: false,
  jam: 0,
});

const makeGuard = (id: number): GuardState => ({
  id,
  spawnAt: (id + 1) * GUARD.spawnInterval,
  status: 'off',
  warn: 0,
  spawn: [0, 0],
  body: createPlayer(),
  path: [],
  pathIdx: 0,
  repath: 0,
  alerted: false,
  stamina: GUARD.runDuration,
  restLeft: 0,
  speech: null,
  lastLine: '',
  speechLeft: 0,
  nextSpeech: 0,
});

function say(g: GuardState, lines: string[]) {
  const pool = lines.length > 1 ? lines.filter((l) => l !== g.lastLine) : lines;
  g.speech = pool[Math.floor(Math.random() * pool.length)];
  g.lastLine = g.speech;
  g.speechLeft = GUARD.speechShow;
}

export const runtime = {
  venue: VENUES.mart as Venue,
  difficulty: 'normal' as Difficulty,
  boxes: [] as Box[], // 이동을 막는 모든 집기
  occluders: [] as Box[], // 그중 CCTV 시야를 가리는 것
  player: createPlayer(),
  cams: [] as CamState[],
  guards: [] as GuardState[],
  items: [] as ItemState[],
  itemsTaken: 0,
  shadowPotions: [] as ItemState[], // 그림자 물약 (모으기 목표가 아닌 보조 아이템)
  hideLeft: 0, // 그림자 상태 남은 시간 (0보다 크면 CCTV에 안 찍히고 경비원이 멈춤)
  speedPotions: [] as ItemState[], // 스피드 물약
  speedLeft: 0, // 스피드 상태 남은 시간 (0보다 크면 이동속도 SPEED.mul 배)
  jammers: [] as ItemState[], // CCTV 교란기
  jamLeft: 0, // 가장 최근 교란의 남은 시간 (HUD 용. 카메라마다의 남은 시간은 CamState.jam)
  jamX: 0, // 가장 최근 교란기를 먹은 자리 (퍼지는 고리 연출용)
  jamZ: 0,
  jamAt: -99, // 그때의 clock
  exitOpen: false, // keeper CCTV 를 모두 모아 출구가 열렸는지
  exitAt: 0, // 출구가 열린 clock (문 여는 연출용)
  escapeT: 0, // 탈출한 뒤 지난 시간 (페이드·성공 장면 진행)
  time: 0, // 경과 시간
  level: 1,
  alert: 0, // 감지도 0..1
  alertHold: 0,
  seenCount: 0,
  sinceSeen: 99, // CCTV에 마지막으로 포착된 뒤 지난 시간
  // 클릭 이동
  path: [] as { x: number; z: number }[], // 남은 경유점 (마지막 = 목표)
  pathK: 0,
  moveGoal: null as { x: number; z: number } | null, // 바닥 표시용 목표 지점
  goalAt: 0, // 목표를 찍은 clock (표시 연출용)
  stuckT: 0,
  repaths: 0,
  camYaw: 0, // 메뉴 화면에서 맵을 도는 각도 (플레이 중엔 쓰지 않음)
  camDist: CAMERA.dist, // 휠 줌
  clock: 0, // 연출용 전체 경과 시간
};

/** 클릭 이동: (x,z)까지 길을 찾아 간다. 집기 안을 찍으면 가장 가까운 빈 곳으로 */
export function moveTo(x: number, z: number) {
  const goal = nearestFree(x, z);
  const P = runtime.player;
  runtime.path = findPath(P.pos.x, P.pos.z, goal.x, goal.z) ?? [goal];
  runtime.pathK = 0;
  runtime.moveGoal = goal;
  runtime.goalAt = runtime.clock;
  runtime.stuckT = 0;
  runtime.repaths = 0;
  return goal;
}

export function stopMove() {
  runtime.path = [];
  runtime.pathK = 0;
  runtime.moveGoal = null;
}

function setDir(out: Vector3, yaw: number, pitch: number) {
  const cp = Math.cos(pitch);
  out.set(cp * Math.sin(yaw), -Math.sin(pitch), cp * Math.cos(yaw));
}

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** 추적 CCTV: 바닥 조준점을 주인공 쪽으로 제한 속도로 옮기고, 놓치면 좌우를 훑는다 */
function poseTracker(c: CamState, dt: number, speedMul: number, playing: boolean) {
  const d = c.def;
  // 모서리 기둥에서 매장 안쪽으로 조금 나온 곳에 렌즈
  c.pos.set(d.pole[0] + Math.sin(d.baseYaw) * ARM, d.height, d.pole[1] + Math.cos(d.baseYaw) * ARM);
  const reach = Math.sqrt(Math.max(1, d.range * d.range - d.height * d.height)) - 0.6; // 바닥에서 닿는 수평 거리
  const p = runtime.player.pos;
  const dx = p.x - c.pos.x;
  const dz = p.z - c.pos.z;
  const hd = Math.hypot(dx, dz);
  const inPan = Math.abs(angleDiff(Math.atan2(dx, dz), d.baseYaw)) <= d.amp;
  chest.set(p.x, p.y + 1.0, p.z);
  const visible =
    playing &&
    runtime.hideLeft <= 0 && // 그림자 상태면 추적 CCTV 도 놓친다
    c.status === 'active' &&
    inPan &&
    hd < reach + 4 &&
    !lineBlocked(c.pos, chest, runtime.occluders);
  if (visible) {
    if (!c.tracking) c.react = TRACKER.reaction; // 새로 발견: 잠깐 멈칫한 뒤 따라온다
    const k = Math.min(1, reach / Math.max(hd, 1e-3));
    c.lastX = c.pos.x + dx * k;
    c.lastZ = c.pos.z + dz * k;
    c.lost = 0;
  } else {
    c.lost += dt;
  }
  c.tracking = c.lost < LOST_GRACE;

  let tx: number;
  let tz: number;
  let speed: number;
  if (c.tracking) {
    tx = c.lastX;
    tz = c.lastZ;
    c.react -= dt;
    speed = c.react > 0 ? 0 : TRACKER.aimSpeed * speedMul;
  } else {
    const yaw = d.baseYaw + d.amp * 0.8 * Math.sin(c.phaseAcc);
    tx = c.pos.x + Math.sin(yaw) * reach * 0.6;
    tz = c.pos.z + Math.cos(yaw) * reach * 0.6;
    speed = TRACKER.aimSpeed * 0.7;
  }
  const ax = tx - c.aimX;
  const az = tz - c.aimZ;
  const al = Math.hypot(ax, az);
  const step = speed * dt;
  if (al > step) {
    c.aimX += (ax / al) * step;
    c.aimZ += (az / al) * step;
  } else {
    c.aimX = tx;
    c.aimZ = tz;
  }
  c.dir.set(c.aimX - c.pos.x, -c.pos.y, c.aimZ - c.pos.z).normalize();
}

/** sweep·spin·rail 카메라를 지금 위상(phaseAcc)에 맞는 자리·방향으로 놓는다 */
function placeCam(c: CamState) {
  const d = c.def;
  switch (d.kind) {
    case 'sweep':
      c.pos.set(d.pole[0] + Math.sin(d.baseYaw) * ARM, d.height, d.pole[1] + Math.cos(d.baseYaw) * ARM);
      setDir(c.dir, d.baseYaw + d.amp * Math.sin(c.phaseAcc), d.pitch);
      break;
    case 'spin':
      c.pos.set(d.pole[0], d.height, d.pole[1]);
      setDir(c.dir, d.baseYaw + c.phaseAcc, d.pitch);
      break;
    case 'rail': {
      // 레일 양 끝 사이를 천천히 왕복하며 바로 아래를 비춘다
      const t = 0.5 - 0.5 * Math.cos(c.phaseAcc);
      c.pos.set(d.pole[0] + (d.end[0] - d.pole[0]) * t, d.height, d.pole[1] + (d.end[1] - d.pole[1]) * t);
      c.dir.set(0, -1, 0);
      break;
    }
  }
}

function poseCam(c: CamState, dt: number, speedMul: number, level: number, playing: boolean) {
  const d = c.def;
  const jammed = c.jam > 0; // 교란기로 꺼진 카메라는 그 자리에 멈추고 가동 준비도 멈춘다
  if (c.status === 'boot' && !jammed) {
    c.boot = Math.min(1, c.boot + dt / BOOT_DURATION);
    if (c.boot >= 1) c.status = 'active';
  }
  if (c.status !== 'dormant' && !jammed) c.phaseAcc += (d.kind === 'tracker' ? TRACKER.idleSpeed : d.speed) * dt * speedMul;
  c.half = d.half * CAM_ZONE_SCALE * Math.min(1.2, 1 + 0.015 * (level - 1)); // 레벨이 오를수록 시야가 조금씩 넓어짐
  c.range = d.range * CAM_ZONE_SCALE;

  if (d.kind !== 'tracker') placeCam(c);
  else if (!jammed) poseTracker(c, dt, speedMul, playing);
  else {
    c.tracking = false; // 꺼진 추적 CCTV 는 주인공을 놓친다
    c.lost = 99;
  }

  if (jammed && c.status !== 'dormant') {
    // 꺼짐: 감시 구역이 빠르게 사라졌다가, 다시 켜지기 전 JAMMER.blink 동안 깜빡여 알린다
    if (c.jam < JAMMER.blink) c.alpha = Math.sin(c.jam * Math.PI * 12) > 0 ? 0.55 : 0.1; // 가동 준비 깜빡임과 같은 세기
    else c.alpha += (0 - c.alpha) * Math.min(1, dt * 12);
  } else if (c.status === 'boot') {
    c.alpha = Math.sin(c.boot * Math.PI * 10) > 0 ? 0.55 : 0.12; // 깜빡임: 아직 감지하지 않음
  } else {
    const target = c.status === 'active' ? 1 : 0;
    c.alpha += (target - c.alpha) * Math.min(1, dt * 6);
  }
  c.hot += ((c.seeing ? 1 : 0) - c.hot) * Math.min(1, dt * 10);
}

const chest = new Vector3();

// 반경 1 원 안의 표본점 (가운데 + 동심원 세 겹). 교란 반경을 곱해 바닥 점으로 쓴다
const DISC: [number, number][] = [[0, 0]];
for (const [r, n] of [
  [0.35, 6],
  [0.7, 12],
  [1, 18],
] as const) {
  for (let i = 0; i < n; i++) DISC.push([Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r]);
}
const probe = new Vector3();

/**
 * 이 카메라가 (x, z) 반경 r 안의 바닥을 비추는지.
 * 카메라 자체가 반경 안에 있거나, 움직이는 한 바퀴(위상 24단계) 동안 한 번이라도 그 안 바닥을 보면 그렇다고 본다.
 * 추적 CCTV 는 주인공을 따라 고개를 돌리므로 좌우 회전 범위 안이면서 닿는 거리 안이면 그렇다고 본다.
 */
export function camWatchesNear(c: CamState, x: number, z: number, r: number): boolean {
  if (Math.hypot(c.pos.x - x, c.pos.z - z) < r) return true;
  const d = c.def;
  if (d.kind === 'tracker') {
    const dx = x - c.pos.x;
    const dz = z - c.pos.z;
    const reach = Math.sqrt(Math.max(1, d.range * d.range - d.height * d.height));
    return Math.hypot(dx, dz) < reach + r && Math.abs(angleDiff(Math.atan2(dx, dz), d.baseYaw)) <= d.amp + 0.3;
  }
  const phase = c.phaseAcc;
  let hit = false;
  for (let k = 0; k < 24 && !hit; k++) {
    c.phaseAcc = (k / 24) * Math.PI * 2;
    placeCam(c);
    for (const [ux, uz] of DISC) {
      probe.set(x + ux * r, 0.05, z + uz * r);
      if (camSees(c, probe, runtime.occluders)) {
        hit = true;
        break;
      }
    }
  }
  c.phaseAcc = phase;
  placeCam(c);
  return hit;
}

/** 교란기: (x, z) 주변 바닥을 비추는 카메라를 JAMMER.duration 동안 끈다. 끈 카메라 중 켜져 있던 수를 돌려준다 */
function jamCams(x: number, z: number) {
  let n = 0;
  for (const c of runtime.cams) {
    if (!camWatchesNear(c, x, z, JAMMER.radius)) continue;
    if (c.status !== 'dormant') n++; // 아직 가동 전인 카메라도 꺼 두지만 세지는 않는다
    c.jam = JAMMER.duration;
    c.seeing = false;
  }
  return n;
}

function lineBlocked(a: Vector3, b: Vector3, boxes: Box[]) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  for (const box of boxes) if (segmentHitsBox(a, dx, dy, dz, box)) return true;
  return false;
}

/** 선분 (o → o+d, t∈[0,1]) 이 상자를 지나가는지. 끝점이 상자 표면에 있으면 가린 것으로 보지 않는다. */
function segmentHitsBox(o: Vector3, dx: number, dy: number, dz: number, b: Box): boolean {
  const os = [o.x, o.y, o.z];
  const ds = [dx, dy, dz];
  let tNear = -Infinity;
  let tFar = Infinity;
  for (let i = 0; i < 3; i++) {
    const d = Math.abs(ds[i]) < 1e-5 ? 1e-5 : ds[i];
    const t1 = (b.min[i] - os[i]) / d;
    const t2 = (b.max[i] - os[i]) / d;
    tNear = Math.max(tNear, Math.min(t1, t2));
    tFar = Math.min(tFar, Math.max(t1, t2));
  }
  return tFar >= Math.max(tNear, 0) && tNear < 0.998;
}

/** 카메라가 점 p 를 보는가. 바닥 셰이더(cctvMaterial.ts)와 같은 판정식을 쓴다. */
export function camSees(c: CamState, p: Vector3, boxes: Box[]): boolean {
  const dx = p.x - c.pos.x;
  const dy = p.y - c.pos.y;
  const dz = p.z - c.pos.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4 || dist > c.range) return false;
  const cos = (dx * c.dir.x + dy * c.dir.y + dz * c.dir.z) / dist;
  if (cos < Math.cos(c.half)) return false;
  for (const b of boxes) if (segmentHitsBox(c.pos, dx, dy, dz, b)) return false;
  return true;
}

function hideGuard(g: GuardState) {
  g.status = 'off';
  g.spawnAt = (g.id + 1) * GUARD.spawnInterval; // 지난 판에 출구가 열려 앞당겨졌을 수 있음
  g.warn = 0;
  g.path = [];
  g.pathIdx = 0;
  g.alerted = false;
  g.stamina = GUARD.runDuration;
  g.restLeft = 0;
  g.speech = null;
  g.speechLeft = 0;
  g.nextSpeech = 0;
  resetPlayer(g.body, 0, 0, 0);
  g.body.pos.set(0, -50, 0);
}

/** 주인공과 다른 경비원에게서 가장 먼 출동 지점 */
function pickSpawn(): [number, number] {
  const p = runtime.player.pos;
  const spawns = runtime.venue.guardSpawns;
  let best = spawns[0];
  let bestScore = -Infinity;
  for (const s of spawns) {
    let score = Math.hypot(s[0] - p.x, s[1] - p.z);
    for (const g of runtime.guards) {
      if (g.status === 'off') continue;
      const gx = g.status === 'warning' ? g.spawn[0] : g.body.pos.x;
      const gz = g.status === 'warning' ? g.spawn[1] : g.body.pos.z;
      if (Math.hypot(s[0] - gx, s[1] - gz) < 4) score -= 30;
    }
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

/** 매장·난이도를 바꾼다: 집기·카메라·경비원·아이템 구성과 길찾기 격자를 새로 만든다 */
export function loadVenue(id: VenueId, difficulty: Difficulty) {
  const v = VENUES[id];
  const diff = DIFFICULTIES[difficulty];
  runtime.venue = v;
  runtime.difficulty = difficulty;
  runtime.items = Array.from({ length: ITEM_COUNT }, (_, i) => ({ id: i, x: 0, z: 0, taken: false, takenAt: 0 }));
  const blank = (_: unknown, i: number): ItemState => ({ id: i, x: 0, z: 0, taken: false, takenAt: 0 });
  runtime.shadowPotions = Array.from({ length: SHADOW.count }, blank);
  runtime.speedPotions = Array.from({ length: SPEED.count }, blank);
  runtime.jammers = Array.from({ length: JAMMER.count }, blank);
  runtime.boxes = v.boxes;
  runtime.occluders = v.boxes.filter((b) => b.occludes);
  const slots = diff.trackers ? [...v.cams, ...v.trackers] : v.cams;
  runtime.cams = slots.slice(0, MAX_CAMS).map((slot, i) => makeCam({ ...slot, id: i }));
  runtime.guards = diff.guards ? Array.from({ length: v.maxGuards }, (_, i) => makeGuard(i)) : [];
  setWorldHalf(v.half);
  buildNav(v.boxes, v.half);
  resetRun();
}

/**
 * keeper CCTV 와 보조 아이템(물약·교란기)을 판마다 무작위 자리에 놓는다.
 * 주인공이 걸어서 닿는 빈 바닥 중 출발점·경비원 출동 지점에서 떨어진 곳을 고르고,
 * 한쪽에 몰리지 않게 서로 간격을 매장 크기에 맞춰 띄운다 (다 못 채우면 간격을 조금씩 줄여 다시 뽑음).
 * 보조 아이템도 같은 간격으로 함께 뽑아 CCTV 와 겹치지 않는다.
 */
function placeItems() {
  const v = runtime.venue;
  const [sx, sz] = v.spawn;
  const cells = reachableFree(sx, sz).filter(
    (c) =>
      Math.hypot(c.x - sx, c.z - sz) >= ITEM.spawnGap &&
      v.guardSpawns.every(([gx, gz]) => Math.hypot(c.x - gx, c.z - gz) >= ITEM.guardGap),
  );
  const all = [...runtime.items, ...runtime.shadowPotions, ...runtime.speedPotions, ...runtime.jammers];
  let picked: { x: number; z: number }[] = [];
  for (let gap = v.half * 0.4; gap > 0.5 && picked.length < all.length; gap *= 0.85) {
    // 섞기 (Fisher–Yates)
    for (let i = cells.length - 1; i > 0; i--) {
      const k = Math.floor(Math.random() * (i + 1));
      [cells[i], cells[k]] = [cells[k], cells[i]];
    }
    picked = [];
    for (const c of cells) {
      if (picked.every((p) => Math.hypot(p.x - c.x, p.z - c.z) >= gap)) picked.push(c);
      if (picked.length === all.length) break;
    }
  }
  all.forEach((it, i) => {
    const c = picked[i] ?? cells[i] ?? { x: sx, z: sz - ITEM.spawnGap };
    // 격자 중심에서 살짝 흩뜨려 줄 맞춘 느낌을 없앤다
    it.x = c.x + (Math.random() - 0.5) * 0.4;
    it.z = c.z + (Math.random() - 0.5) * 0.4;
    it.taken = false;
    it.takenAt = 0;
  });
}

export function resetRun() {
  const v = runtime.venue;
  // 입구(남쪽)에서 북쪽(화면 위)을 보고 시작
  resetPlayer(runtime.player, Math.PI, v.spawn[0], v.spawn[1]);
  stopMove();
  runtime.camYaw = 0;
  runtime.time = 0;
  runtime.level = 1;
  runtime.alert = 0;
  runtime.alertHold = 0;
  runtime.seenCount = 0;
  runtime.sinceSeen = 99;
  runtime.itemsTaken = 0;
  runtime.exitOpen = false;
  runtime.exitAt = 0;
  runtime.escapeT = 0;
  runtime.hideLeft = 0;
  runtime.speedLeft = 0;
  runtime.jamLeft = 0;
  runtime.jamAt = -99;
  placeItems();
  for (const c of runtime.cams) {
    const on = c.def.level <= 1;
    c.status = on ? 'active' : 'dormant';
    c.boot = on ? 1 : 0;
    c.phaseAcc = c.def.phase;
    c.alpha = on ? 1 : 0;
    c.hot = 0;
    c.seeing = false;
    c.lost = 99;
    c.tracking = false;
    c.jam = 0;
    if (c.def.kind === 'tracker') {
      const r = Math.sqrt(Math.max(1, c.def.range ** 2 - c.def.height ** 2)) * 0.5;
      c.aimX = c.def.pole[0] + Math.sin(c.def.baseYaw) * r;
      c.aimZ = c.def.pole[1] + Math.cos(c.def.baseYaw) * r;
    }
    poseCam(c, 0, 1, 1, false);
  }
  for (const g of runtime.guards) hideGuard(g);
}

/** 열린 출구 문턱 안인지: 문 폭 안쪽이면서 북쪽 벽에서 EXIT.reach 이내 */
export function atExit(x: number, z: number) {
  const v = runtime.venue;
  return Math.abs(x - v.exit) < EXIT.width / 2 - 0.2 && z < -v.half + EXIT.reach;
}

/** 출구가 열리면 아직 나오지 않은 경비원이 3초 간격으로 출동하도록 앞당긴다 (원래 더 이르면 그대로) */
function hurryGuards() {
  let at = runtime.time;
  for (const g of runtime.guards) {
    if (g.status !== 'off') continue;
    at = Math.min(g.spawnAt, at + GUARD.exitSpawnInterval);
    g.spawnAt = at;
  }
}

export interface TickInput {
  keyX: number; // WASD·방향키: 화면 기준 = 월드 기준 (오른쪽 = +x, 위 = -z), -1..1
  keyZ: number;
  steer: { x: number; z: number } | null; // 누른 채 끌기: 커서가 가리키는 바닥 지점 (곧장 따라감)
  jump: boolean;
}

export interface TickEvents {
  levelUp: number;
  spawned: number;
  trackersOn: number; // 이번 레벨업에 가동을 시작한 추적 CCTV 수
  guardWarn: number;
  guardSpawned: number;
  jumped: boolean;
  landed: number;
  caught: CaughtBy | null;
  picked: number; // 이번 프레임에 주운 keeper CCTV 수
  shadow: boolean; // 그림자 물약을 먹음
  unhidden: boolean; // 그림자 상태가 풀림
  speed: boolean; // 스피드 물약을 먹음
  slowed: boolean; // 스피드 상태가 풀림
  jammer: boolean; // CCTV 교란기를 먹음
  jammedCams: number; // 그때 꺼진 (켜져 있던) CCTV 수
  unjammed: boolean; // 교란이 끝나 꺼졌던 CCTV 가 다시 켜짐
  opened: boolean; // 마지막 CCTV 를 주워 출구가 열림
  escaped: boolean; // 열린 출구로 나감 (승리)
}

const feet = new Vector3();

function updateGuards(dt: number, playing: boolean, ev: TickEvents) {
  const p = runtime.player;
  const hidden = runtime.hideLeft > 0;
  const alerted = runtime.sinceSeen < GUARD.alertMemory;
  const speed = Math.min(GUARD.maxSpeed, GUARD.baseSpeed + GUARD.speedPerLevel * (runtime.level - 1));

  for (const g of runtime.guards) {
    if (!playing) continue; // 게임 오버 화면에서는 그 자리에 멈춤
    if (g.status === 'off') {
      // 출동 2초 전부터 빛기둥으로 예고 → 10초, 20초, 30초… 에 한 명씩 나타난다
      if (runtime.time >= g.spawnAt - GUARD.warnDuration) {
        g.status = 'warning';
        g.warn = 0;
        g.spawn = pickSpawn();
        ev.guardWarn++;
      }
      continue;
    }
    if (g.status === 'warning') {
      g.warn += dt / GUARD.warnDuration;
      if (g.warn >= 1) {
        g.status = 'active';
        resetPlayer(g.body, Math.atan2(p.pos.x - g.spawn[0], p.pos.z - g.spawn[1]));
        g.body.pos.set(g.spawn[0], 0, g.spawn[1]);
        g.repath = 0;
        g.stamina = GUARD.runDuration;
        g.restLeft = 0;
        say(g, chaseLines());
        g.nextSpeech = GUARD.speechMin + Math.random() * (GUARD.speechMax - GUARD.speechMin);
        ev.guardSpawned++;
      }
      continue;
    }

    const b = g.body;
    g.speechLeft -= dt;
    if (g.speechLeft <= 0) g.speech = null;

    // 그림자 물약: 주인공을 놓쳐 그 자리에 얼어붙는다 (뛴 시간·쉬는 시간도 멈춤). 풀리면 곧바로 다시 길을 찾는다
    if (hidden) {
      b.vel.x = 0;
      b.vel.z = 0;
      g.alerted = false;
      g.repath = 0;
      stepPlayer(b, 0, 0, false, dt, runtime.boxes, NO_CIRCLES, speed);
      continue;
    }

    // 체력: 18초 뛰면 5초 쉰다
    if (g.restLeft > 0) {
      g.restLeft -= dt;
      g.alerted = false;
      if (g.restLeft <= 0) {
        g.restLeft = 0;
        g.stamina = GUARD.runDuration;
        g.repath = 0;
        say(g, RESUME_LINES);
        g.nextSpeech = GUARD.speechMin + Math.random() * (GUARD.speechMax - GUARD.speechMin);
      } else {
        stepPlayer(b, 0, 0, false, dt, runtime.boxes, NO_CIRCLES, speed); // 제자리에 멈춰 숨을 고른다
        continue;
      }
    }
    g.stamina -= dt;
    if (g.stamina <= 0) {
      g.restLeft = GUARD.restDuration;
      say(g, TIRED_LINES);
      stepPlayer(b, 0, 0, false, dt, runtime.boxes, NO_CIRCLES, speed);
      continue;
    }
    // 쫓으면서 3~5초마다 한마디
    g.nextSpeech -= dt;
    if (g.nextSpeech <= 0) {
      say(g, alerted && Math.random() < 0.5 ? ALERT_LINES : chaseLines());
      g.nextSpeech = GUARD.speechMin + Math.random() * (GUARD.speechMax - GUARD.speechMin);
    }

    g.alerted = alerted;
    g.repath -= dt;
    if (g.repath <= 0) {
      g.repath = GUARD.repathInterval;
      g.path = findPath(b.pos.x, b.pos.z, p.pos.x, p.pos.z) ?? [];
      g.pathIdx = 0;
    }

    // 주인공이 직선으로 보이면 곧장, 아니면 경로를 따라가되 보이는 가장 먼 점으로 지름길
    let tx = p.pos.x;
    let tz = p.pos.z;
    if (!clearLine(b.pos.x, b.pos.z, tx, tz) && g.path.length > 0) {
      while (
        g.pathIdx < g.path.length - 1 &&
        Math.hypot(g.path[g.pathIdx].x - b.pos.x, g.path[g.pathIdx].z - b.pos.z) < 0.7
      ) {
        g.pathIdx++;
      }
      for (let j = Math.min(g.path.length - 1, g.pathIdx + 5); j > g.pathIdx; j--) {
        if (clearLine(b.pos.x, b.pos.z, g.path[j].x, g.path[j].z)) {
          g.pathIdx = j;
          break;
        }
      }
      tx = g.path[g.pathIdx].x;
      tz = g.path[g.pathIdx].z;
    }
    const dx = tx - b.pos.x;
    const dz = tz - b.pos.z;
    const l = Math.hypot(dx, dz);
    stepPlayer(
      b,
      l > 0.05 ? dx / l : 0,
      l > 0.05 ? dz / l : 0,
      false,
      dt,
      runtime.boxes,
      NO_CIRCLES,
      speed * (alerted ? GUARD.alertBoost : 1),
    );
    if (Math.hypot(b.vel.x, b.vel.z) > 0.3) {
      b.facing = lerpAngle(b.facing, Math.atan2(b.vel.x, b.vel.z), 1 - Math.exp(-10 * dt));
    }
  }

  // 경비원끼리 겹치지 않게
  const active = runtime.guards.filter((g) => g.status === 'active');
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i].body.pos;
      const c = active[j].body.pos;
      const dx = c.x - a.x;
      const dz = c.z - a.z;
      const d = Math.hypot(dx, dz);
      const min = GUARD.radius * 2;
      if (d < min && d > 1e-4) {
        const push = (min - d) / 2;
        a.x -= (dx / d) * push;
        a.z -= (dz / d) * push;
        c.x += (dx / d) * push;
        c.z += (dz / d) * push;
      }
    }
  }

  // 체포 판정 (상자 위 한가운데에 올라서 있으면 손이 닿지 않음).
  // 쉬는 경비원과 그림자 상태에서 멈춘 경비원은 잡지 못하고 몸으로 길만 막는다
  if (playing) {
    for (const g of active) {
      const dx = p.pos.x - g.body.pos.x;
      const dz = p.pos.z - g.body.pos.z;
      const d = Math.hypot(dx, dz);
      const reachable = p.pos.y - g.body.pos.y < 1.05;
      if (g.restLeft > 0 || hidden) {
        const min = GUARD.radius * 2;
        if (reachable && d < min && d > 1e-4) {
          p.pos.x += (dx / d) * (min - d);
          p.pos.z += (dz / d) * (min - d);
        }
      } else if (d < GUARD.catchDistance && reachable) {
        ev.caught = 'guard';
      }
    }
  }
}

/** 클릭 이동 경로를 따라가는 이번 프레임의 이동 방향 (도착하면 경로를 지운다) */
function followPath(dt: number): [number, number] {
  const P = runtime.player;
  const path = runtime.path;
  // 다음 경유점이 곧장 보이면 건너뛰어 지그재그 없이 간다
  while (runtime.pathK < path.length - 1 && clearLine(P.pos.x, P.pos.z, path[runtime.pathK + 1].x, path[runtime.pathK + 1].z)) {
    runtime.pathK++;
  }
  const w = path[runtime.pathK];
  const dx = w.x - P.pos.x;
  const dz = w.z - P.pos.z;
  const d = Math.hypot(dx, dz);
  const last = runtime.pathK === path.length - 1;
  if (last && d < MOVE.arrive) {
    stopMove();
    return [0, 0];
  }
  if (!last && d < 0.35) {
    runtime.pathK++;
    return followPath(dt);
  }
  // 경비원에게 밀리는 등으로 제자리면 다시 길을 찾고, 그래도 안 되면 멈춘다
  if (P.onGround && Math.hypot(P.vel.x, P.vel.z) < 0.6) runtime.stuckT += dt;
  else runtime.stuckT = 0;
  if (runtime.stuckT > 0.5 && runtime.moveGoal) {
    if (runtime.repaths >= 2) {
      stopMove();
      return [0, 0];
    }
    const g = runtime.moveGoal;
    const tries = runtime.repaths + 1;
    moveTo(g.x, g.z);
    runtime.repaths = tries;
    return [0, 0];
  }
  const k = last ? Math.min(1, d / MOVE.brake) : 1; // 마지막엔 감속해 지나치지 않게
  return [(dx / d) * k, (dz / d) * k];
}

export function tick(dt: number, phase: Phase, inp: TickInput): TickEvents {
  const ev: TickEvents = {
    levelUp: 0,
    spawned: 0,
    trackersOn: 0,
    guardWarn: 0,
    guardSpawned: 0,
    jumped: false,
    landed: 0,
    caught: null,
    picked: 0,
    shadow: false,
    unhidden: false,
    speed: false,
    slowed: false,
    jammer: false,
    jammedCams: 0,
    unjammed: false,
    opened: false,
    escaped: false,
  };
  const playing = phase === 'playing';
  runtime.clock += dt;

  if (playing) {
    runtime.time += dt;
    if (runtime.hideLeft > 0) {
      runtime.hideLeft = Math.max(0, runtime.hideLeft - dt);
      if (runtime.hideLeft === 0) ev.unhidden = true;
    }
    if (runtime.speedLeft > 0) {
      runtime.speedLeft = Math.max(0, runtime.speedLeft - dt);
      if (runtime.speedLeft === 0) ev.slowed = true;
    }
    for (const c of runtime.cams) if (c.jam > 0) c.jam = Math.max(0, c.jam - dt);
    if (runtime.jamLeft > 0) {
      runtime.jamLeft = Math.max(0, runtime.jamLeft - dt);
      if (runtime.jamLeft === 0) ev.unjammed = true;
    }
    const lvl = 1 + Math.floor(runtime.time / LEVEL_DURATION);
    if (lvl > runtime.level) {
      runtime.level = lvl;
      ev.levelUp = lvl;
      for (const c of runtime.cams) {
        if (c.status === 'dormant' && c.def.level <= lvl) {
          c.status = 'boot';
          c.boot = 0;
          ev.spawned++;
          if (c.def.kind === 'tracker') ev.trackersOn++;
        }
      }
    }
  }

  // 주인공 이동: 키(화면 기준) > 누른 채 끌기(커서 쪽으로 곧장) > 클릭(길찾기 경로) 순으로 따른다.
  // 몸은 가는 방향으로 돌아서지만 화면(카메라)은 돌지 않는다.
  const P = runtime.player;
  let wx = 0;
  let wz = 0;
  if (playing) {
    if (inp.keyX || inp.keyZ) {
      stopMove();
      const l = Math.hypot(inp.keyX, inp.keyZ);
      wx = inp.keyX / l;
      wz = inp.keyZ / l;
    } else if (inp.steer) {
      stopMove();
      const dx = inp.steer.x - P.pos.x;
      const dz = inp.steer.z - P.pos.z;
      const l = Math.hypot(dx, dz);
      if (l > MOVE.steerStop) {
        wx = dx / l;
        wz = dz / l;
      }
    } else if (runtime.path.length) {
      const m = followPath(dt);
      wx = m[0];
      wz = m[1];
    }
  } else {
    stopMove();
  }
  const moveSpeed = PLAYER.speed * (runtime.speedLeft > 0 ? SPEED.mul : 1); // 스피드 물약을 먹으면 빨라짐
  const step = stepPlayer(P, wx, wz, playing && inp.jump, dt, runtime.boxes, NO_CIRCLES, moveSpeed);
  ev.jumped = step.jumped;
  ev.landed = step.landed;
  if (Math.hypot(P.vel.x, P.vel.z) > 0.4) {
    P.facing = lerpAngle(P.facing, Math.atan2(P.vel.x, P.vel.z), 1 - Math.exp(-PLAYER.faceTurn * dt));
  }

  // keeper CCTV·물약: 주인공 몸에 닿으면 자동 획득 (점프 중에도)
  if (playing) {
    const touching = (it: ItemState) =>
      !it.taken &&
      Math.hypot(P.pos.x - it.x, P.pos.z - it.z) < ITEM.pickupRadius &&
      Math.abs(P.pos.y + PLAYER.height * 0.5 - ITEM.height) < PLAYER.height * 0.5 + 0.4;
    for (const it of runtime.items) {
      if (!touching(it)) continue;
      it.taken = true;
      it.takenAt = runtime.clock;
      runtime.itemsTaken++;
      ev.picked++;
    }
    for (const it of runtime.shadowPotions) {
      if (!touching(it)) continue;
      it.taken = true;
      it.takenAt = runtime.clock;
      runtime.hideLeft = SHADOW.duration; // 숨은 채로 또 먹으면 다시 3초
      ev.shadow = true;
      ev.unhidden = false;
    }
    for (const it of runtime.speedPotions) {
      if (!touching(it)) continue;
      it.taken = true;
      it.takenAt = runtime.clock;
      runtime.speedLeft = SPEED.duration;
      ev.speed = true;
      ev.slowed = false;
    }
    for (const it of runtime.jammers) {
      if (!touching(it)) continue;
      it.taken = true;
      it.takenAt = runtime.clock;
      ev.jammer = true;
      ev.jammedCams += jamCams(it.x, it.z);
      runtime.jamLeft = JAMMER.duration;
      runtime.jamX = it.x;
      runtime.jamZ = it.z;
      runtime.jamAt = runtime.clock;
      ev.unjammed = false;
    }
    if (ev.shadow) for (const g of runtime.guards) if (g.status === 'active') say(g, LOST_LINES);
    if (ev.picked && !runtime.exitOpen && runtime.itemsTaken >= runtime.items.length) {
      runtime.exitOpen = true;
      runtime.exitAt = runtime.clock;
      ev.opened = true;
      hurryGuards();
    }
    if (runtime.exitOpen && atExit(P.pos.x, P.pos.z)) ev.escaped = true;
  }

  const speedMul = Math.min(MAX_SPEED_MUL, 1 + SPEED_PER_LEVEL * (runtime.level - 1));
  for (const c of runtime.cams) poseCam(c, dt, speedMul, runtime.level, playing);

  // 감지 판정: 주인공 발밑 한 점이 감시 구역 안이면 '보이는' 것 (그림자 상태면 어디서도 안 보임, 교란된 CCTV 는 못 봄)
  feet.set(P.pos.x, P.pos.y + 0.05, P.pos.z);
  const hidden = runtime.hideLeft > 0;
  let seen = 0;
  for (const c of runtime.cams) {
    c.seeing = playing && !hidden && c.jam <= 0 && c.status === 'active' && camSees(c, feet, runtime.occluders);
    if (c.seeing) seen++;
  }
  runtime.seenCount = seen;
  runtime.sinceSeen = seen > 0 ? 0 : runtime.sinceSeen + dt;

  if (playing) {
    if (seen > 0) {
      runtime.alert += ALERT.fillPerSec * (1 + ALERT.extraCamFactor * (seen - 1)) * dt;
      runtime.alertHold = ALERT.drainDelay;
    } else {
      runtime.alertHold -= dt;
      if (runtime.alertHold <= 0) runtime.alert = Math.max(0, runtime.alert - ALERT.drainPerSec * dt);
    }
    if (runtime.alert >= 1) {
      runtime.alert = 1;
      ev.caught = 'cctv';
    }
  }

  updateGuards(dt, playing, ev);
  if (ev.escaped) ev.caught = null; // 문을 나서는 순간 잡혀도 탈출로 친다

  return ev;
}

loadVenue('mart', 'normal');
