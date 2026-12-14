// 매장(맵) 데이터: 마트·편의점·식당·카페·은행·백화점. 모두 영업이 끝난 밤의 매장이다.
// 좌표: 바닥 중앙이 원점, 북쪽 = -z. 주인공은 남쪽(입구)에서 북쪽을 보고 시작한다.

export type Vec3 = [number, number, number];
export type Side = 'n' | 's' | 'w' | 'e';
export type FixtureStyle =
  | 'shelf'
  | 'fridge'
  | 'freezer'
  | 'counter'
  | 'table'
  | 'sofa'
  | 'booth'
  | 'pillar'
  | 'plant'
  | 'atm'
  | 'vault'
  | 'cabinet'
  | 'bench'
  | 'stove'
  | 'display'
  | 'desk'
  | 'gap'; // 쌍둥이 빌딩 사이 건물 밖 공간 (넘을 수 없음, 낮은 외벽과 어두운 바닥으로 그림)

/** 축 정렬 상자. 이동을 막고, occludes 이면 CCTV 시야도 가린다(뒤쪽이 사각지대). 높이 1.27 이하는 점프로 넘을 수 있다. */
export interface Box {
  min: Vec3;
  max: Vec3;
  style: FixtureStyle;
  color: string;
  occludes: boolean;
  face?: Side; // 냉장고 문·ATM 화면 등 앞면 방향
}

export interface Circle {
  x: number;
  z: number;
  r: number;
  top: number;
}

/**
 * 반복형: sweep(벽에서 좌우 왕복) · spin(천장 돔, 360도 회전) · rail(천장 레일을 따라 왕복)
 * 추적형: tracker(주인공이 보이면 그쪽으로 고개를 돌려 따라옴. 회전 속도에 한계가 있어 달려서 벗어날 수 있음)
 */
export type CamKind = 'sweep' | 'spin' | 'rail' | 'tracker';

export interface CamDef {
  id: number;
  kind: CamKind;
  level: number; // 이 레벨이 되면 가동
  pole: [number, number]; // 기둥(또는 천장 고정점·레일 시작점) 위치
  end: [number, number]; // rail 끝점
  poleBase: number;
  height: number; // 렌즈 높이
  baseYaw: number; // 기본 방향 (라디안, +z 기준)
  amp: number; // sweep 왕복 각도 / tracker 좌우 회전 한계
  speed: number; // rad/s
  phase: number;
  pitch: number; // 아래로 숙인 각도
  half: number; // 시야 원뿔 반각
  range: number;
}

export type CamSlot = Omit<CamDef, 'id'>;

export type VenueId = 'mart' | 'convenience' | 'restaurant' | 'cafe' | 'bank' | 'department';
export type FloorStyle = 'vinyl' | 'tile' | 'plank' | 'marble';

export interface Venue {
  id: VenueId;
  name: string;
  sign: string; // 북쪽 벽 간판 영문
  blurb: string;
  half: number; // 바닥 크기 = half*2 정사각형
  floor: { style: FloorStyle; base: string; alt: string; line: string };
  wall: string;
  boxes: Box[];
  cams: CamSlot[]; // 반복형 (모든 난이도)
  trackers: CamSlot[]; // 추적형 (상 난이도에서만). 반복형 대비 약 8:2
  guardSpawns: [number, number][];
  maxGuards: number; // 10초마다 한 명씩 늘어나는 경비원의 최대 인원 (중·상 난이도)
  spawn: [number, number];
  exit: number; // 출구 문: 북쪽 벽(출발점 반대편)의 x 위치. CCTV 를 모두 모으면 열린다
}

export type Difficulty = 'easy' | 'normal' | 'hard';

/** 모아야 하는 keeper CCTV 수 = 게임 목표. 자리는 판마다 무작위 (runtime.placeItems) */
export const ITEM_COUNT = 10;

export const DIFFICULTIES: Record<Difficulty, { label: string; desc: string; guards: boolean; trackers: boolean }> = {
  easy: { label: '하', desc: 'CCTV만', guards: false, trackers: false },
  normal: { label: '중', desc: 'CCTV + 경비원', guards: true, trackers: false },
  hard: { label: '상', desc: 'CCTV + 경비원 + 추적 CCTV', guards: true, trackers: true },
};

// ---------------------------------------------------------------------------
// 빌더

function fx(
  style: FixtureStyle,
  cx: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  color: string,
  o: { occludes?: boolean; face?: Side } = {},
): Box {
  return {
    min: [cx - w / 2, 0, cz - d / 2],
    max: [cx + w / 2, h, cz + d / 2],
    style,
    color,
    occludes: o.occludes ?? style !== 'table',
    face: o.face,
  };
}

const CAM: Omit<CamSlot, 'kind' | 'level'> = {
  pole: [0, 0],
  end: [0, 0],
  poleBase: 0,
  height: 3.8,
  baseYaw: 0,
  amp: 0.9,
  speed: 0.75,
  phase: 0,
  pitch: 0.6,
  half: 0.4,
  range: 11,
};

const HP = Math.PI / 2;

/** 벽 기둥에 달린 좌우 왕복 카메라. t = 벽을 따라간 좌표 */
function wall(half: number, side: Side, t: number, level: number, o: Partial<CamSlot> = {}): CamSlot {
  const e = half + 0.8;
  const pole: [number, number] = side === 'n' ? [t, -e] : side === 's' ? [t, e] : side === 'w' ? [-e, t] : [e, t];
  const baseYaw = side === 'n' ? 0 : side === 's' ? Math.PI : side === 'w' ? HP : -HP;
  return { ...CAM, kind: 'sweep', level, pole, baseYaw, ...o };
}

/** 천장 돔 카메라 (360도 회전) */
function dome(x: number, z: number, level: number, o: Partial<CamSlot> = {}): CamSlot {
  return { ...CAM, kind: 'spin', level, pole: [x, z], height: 3.9, pitch: 0.85, half: 0.38, range: 9, ...o };
}

/** 천장 레일을 따라 왕복하며 바로 아래를 비추는 카메라 */
function rail(x1: number, z1: number, x2: number, z2: number, level: number, o: Partial<CamSlot> = {}): CamSlot {
  return {
    ...CAM,
    kind: 'rail',
    level,
    pole: [x1, z1],
    end: [x2, z2],
    height: 3.9,
    pitch: Math.PI / 2,
    half: 0.5,
    range: 8,
    speed: 0.25,
    ...o,
  };
}

/** 모서리에 달린 추적 카메라 */
function tracker(half: number, corner: 'nw' | 'ne' | 'sw' | 'se', level: number): CamSlot {
  const sx = corner.endsWith('w') ? -1 : 1;
  const sz = corner.startsWith('n') ? -1 : 1;
  const e = half + 0.75; // 외벽 모서리 바깥 기둥
  return {
    ...CAM,
    kind: 'tracker',
    level,
    pole: [sx * e, sz * e],
    baseYaw: Math.atan2(-sx, -sz), // 매장 중앙 쪽
    amp: 1.05,
    speed: 0.5,
    pitch: 0.7,
    half: 0.22, // 좁은 원뿔: 바닥에 지름 3~4m 정도의 조준 원
    range: 10,
  };
}

const WOOD = '#c89b6d';

// ---------------------------------------------------------------------------
// 매장

const MART: Venue = (() => {
  const H = 20;
  return {
    id: 'mart',
    name: '마트',
    sign: 'MART',
    blurb: '긴 진열대 통로와 냉장 코너. 넓지만 카메라도 가장 많다.',
    half: H,
    floor: { style: 'vinyl', base: '#4b5466', alt: '#525c70', line: '#606b82' },
    wall: '#6c7a8f',
    boxes: [
      ...[-12, -7, -2, 3, 8].flatMap((x) => [
        fx('shelf', x, -8, 1.2, 2.0, 9, '#dfe3ea'),
        fx('shelf', x, 8, 1.2, 2.0, 9, '#dfe3ea'),
      ]),
      fx('fridge', 18.8, 0, 1.2, 2.2, 24, '#cfd8e3', { face: 'w' }),
      fx('freezer', -10, -17.5, 12, 0.95, 1.6, '#e8eef5'),
      fx('freezer', 6, -17.5, 10, 0.95, 1.6, '#e8eef5'),
      ...[-12, -6, 0].map((x) => fx('counter', x, 15.5, 1.0, 1.0, 3.5, '#b9c3d6')),
      fx('display', 14, -8, 3.5, 0.9, 3, '#a7d7a0'),
      fx('display', 14, 6, 3.5, 0.9, 3, '#f4c27f'),
    ],
    cams: [
      wall(H, 'n', -10, 1),
      wall(H, 's', 8, 1),
      wall(H, 'w', -6, 1),
      wall(H, 'e', 8, 1),
      dome(-4.5, -8, 1),
      rail(-17, 0, 17, 0, 1),
      dome(5.5, 8, 2, { speed: -0.8 }),
      wall(H, 'n', 10, 3),
      wall(H, 'e', -10, 4),
      dome(14, -2, 5),
      wall(H, 'w', 12, 6),
      wall(H, 's', -10, 7),
      dome(-15, 10, 8, { speed: -0.85 }),
      rail(-15, -15, 15, -15, 9),
      dome(10.5, -14.5, 7, { speed: -0.9 }),
      wall(H, 'e', -2, 10),
    ],
    trackers: [tracker(H, 'nw', 2), tracker(H, 'se', 4), tracker(H, 'ne', 6), tracker(H, 'sw', 8)],
    guardSpawns: [
      [-18, -18],
      [18, -18],
      [-18, 18],
      [-1.5, -18],
      [-18, 0],
      [18, 18],
    ],
    maxGuards: 10,
    spawn: [14, 17],
    exit: -15,
  };
})();

const CONVENIENCE: Venue = (() => {
  const H = 12;
  return {
    id: 'convenience',
    name: '편의점',
    sign: '24H STORE',
    blurb: '좁은 매장, 계산대와 음료 냉장고. 작아서 숨을 곳이 적다.',
    half: H,
    floor: { style: 'tile', base: '#566072', alt: '#5b667a', line: '#6c7890' },
    wall: '#5e7d8c',
    boxes: [
      ...[-6, -1.5, 3].map((x) => fx('shelf', x, 0, 1.0, 1.7, 7, '#e6e9ef')),
      fx('fridge', -2, -11.4, 16, 2.1, 1.0, '#cfd8e3', { face: 's' }),
      fx('counter', 8.6, 3.5, 1.2, 1.0, 6, '#c9b79c'),
      fx('shelf', 11.5, 3.5, 0.8, 2.0, 6, '#d9cfc1'),
      fx('freezer', -8.5, 7, 2.4, 0.9, 1.2, '#e8eef5'),
      fx('table', -6, 11.1, 6, 0.75, 0.8, WOOD),
      fx('counter', 9.5, -8, 2.5, 1.0, 1.0, '#c9b79c'),
    ],
    cams: [
      wall(H, 'n', 8, 1),
      wall(H, 's', -2, 1),
      wall(H, 'w', -3, 1),
      dome(-3.75, 0, 1),
      wall(H, 'e', -5, 2),
      rail(-10, 6, 6, 6, 3),
      dome(5.5, -6, 4, { speed: -0.8 }),
      wall(H, 's', 7, 5),
    ],
    trackers: [tracker(H, 'nw', 2), tracker(H, 'se', 4)],
    guardSpawns: [
      [10.5, -10.5],
      [-10.5, -9],
      [10.5, 10.5],
      [-10.5, 4],
    ],
    maxGuards: 5,
    spawn: [2, 9],
    exit: 9.5, // 북쪽 벽 냉장고 줄 동쪽 끝. 바로 옆 벽 카메라가 출구 앞을 훑는다
  };
})();

const RESTAURANT: Venue = (() => {
  const H = 16;
  return {
    id: 'restaurant',
    name: '식당',
    sign: 'RESTAURANT',
    blurb: '테이블이 늘어선 홀과 안쪽 주방. 테이블은 시야를 가리지 못한다.',
    half: H,
    floor: { style: 'plank', base: '#5e4638', alt: '#664c3d', line: '#4d382c' },
    wall: '#7a5f52',
    boxes: [
      fx('counter', -7, -10.5, 10, 1.05, 1.0, '#d8cbb8'),
      fx('counter', 7, -10.5, 10, 1.05, 1.0, '#d8cbb8'),
      fx('stove', -8, -14, 5, 1.0, 1.6, '#9aa3b0'),
      fx('counter', 3, -13.8, 4, 0.9, 1.2, '#c4ccd6'),
      fx('fridge', 12, -14.8, 2.4, 2.2, 1.2, '#cfd8e3', { face: 's' }),
      ...[-8, -3, 4, 9].flatMap((x) => [-5, 1, 7].map((z) => fx('table', x, z, 1.4, 0.75, 1.4, WOOD))),
      ...[-4, 2, 8].map((z) => fx('booth', -15.1, z, 1.0, 1.3, 3.2, '#b0584f', { face: 'e' })),
      fx('pillar', 0.5, -2, 0.9, 3.5, 0.9, '#a89a8c'),
      fx('pillar', 0.5, 4, 0.9, 3.5, 0.9, '#a89a8c'),
      fx('counter', 11, 13, 2.6, 1.1, 0.9, '#d8cbb8'),
    ],
    cams: [
      wall(H, 'n', -8, 1),
      wall(H, 's', 4, 1, { phase: Math.PI }), // 처음엔 입구 반대쪽으로 돈다
      wall(H, 'w', 5, 1),
      wall(H, 'e', -3, 1),
      dome(-5.5, 4, 1),
      dome(6.5, -2, 2, { speed: -0.8 }),
      rail(-13, -7.5, 13, -7.5, 3),
      wall(H, 'e', 10, 4),
      wall(H, 'n', 8, 5),
      dome(-5, -13, 6),
      wall(H, 'w', -8, 7),
      dome(10, 10, 8, { speed: 0.9 }),
    ],
    trackers: [tracker(H, 'nw', 2), tracker(H, 'se', 4), tracker(H, 'ne', 6)],
    guardSpawns: [
      [-2, -15],
      [-14, 14],
      [14, -12.5],
      [14, 14],
    ],
    maxGuards: 8,
    spawn: [0, 12.5],
    exit: -12,
  };
})();

const CAFE: Venue = (() => {
  const H = 14;
  return {
    id: 'cafe',
    name: '카페',
    sign: 'CAFE',
    blurb: '바 카운터와 소파 좌석, 책장 칸막이. 소파 뒤가 좋은 은신처.',
    half: H,
    floor: { style: 'plank', base: '#544237', alt: '#5b473b', line: '#45362c' },
    wall: '#6e5a4e',
    boxes: [
      fx('shelf', 0, -13.3, 14, 2.2, 0.8, '#8a6a55', { face: 's' }),
      fx('counter', 0, -9.5, 12, 1.05, 1.2, '#e8dccb'),
      fx('counter', 6.6, -7.6, 1.2, 1.05, 2.6, '#e8dccb'),
      fx('display', -9, -9.5, 3, 1.2, 1.2, '#f2e6d8'),
      fx('shelf', -6, 2, 0.6, 2.0, 6, '#8a6a55'),
      fx('sofa', -13, -3, 1.2, 0.8, 4, '#9fb7a0', { face: 'e' }),
      fx('sofa', -13, 6, 1.2, 0.8, 4, '#9fb7a0', { face: 'e' }),
      fx('sofa', 13, 1, 1.2, 0.8, 5, '#c9a7c7', { face: 'w' }),
      ...(
        [
          [-2, -2],
          [2, -2],
          [-2, 4],
          [2, 4],
          [10.3, -3],
          [10.3, 4.5],
          [-10.3, -3],
          [-10.3, 6],
        ] as [number, number][]
      ).map(([x, z]) => fx('table', x, z, 1, 0.75, 1, WOOD)),
      fx('table', 3, 10, 5, 0.75, 1.2, WOOD),
      fx('plant', 11.5, 11.5, 1, 1.8, 1, '#6fae7a'),
      fx('plant', -11.8, -11.8, 1, 1.8, 1, '#6fae7a'),
      fx('pillar', 6, 4, 0.9, 3.5, 0.9, '#b7a796'),
    ],
    cams: [
      wall(H, 'n', -7, 1),
      wall(H, 's', 6, 1, { phase: Math.PI }),
      wall(H, 'w', 2, 1),
      wall(H, 'e', -6, 1),
      dome(0, 1, 1),
      dome(-9, 9, 2, { speed: -0.8 }),
      rail(-11, -5.5, 11, -5.5, 3),
      wall(H, 'e', 8, 4),
      dome(10, -10, 5),
      wall(H, 's', -8, 6),
      wall(H, 'n', 7, 7),
      dome(5, 9, 8, { speed: -0.9 }),
    ],
    trackers: [tracker(H, 'nw', 2), tracker(H, 'se', 4), tracker(H, 'ne', 6)],
    guardSpawns: [
      [12, -12],
      [-12, 12],
      [12, 12],
      [-12, -6],
    ],
    maxGuards: 7,
    spawn: [-3, 11],
    exit: 11,
  };
})();

const BANK: Venue = (() => {
  const H = 16;
  return {
    id: 'bank',
    name: '은행',
    sign: 'BANK',
    blurb: '창구 카운터 너머 금고와 서류함. 카운터는 뛰어넘을 수 있다.',
    half: H,
    floor: { style: 'marble', base: '#4a5560', alt: '#55616d', line: '#6b7886' },
    wall: '#56606d',
    boxes: [
      fx('counter', -3, -8, 20, 1.1, 1.0, '#d9d2c3'),
      ...[-10, -4, 2].map((x) => fx('desk', x, -11.5, 3, 0.8, 1.2, '#7d6a5a')),
      fx('vault', -11, -15.2, 5, 2.6, 1.2, '#8c939e', { face: 's' }),
      fx('cabinet', 5, -15.2, 4, 2.0, 0.8, '#9aa2ad'),
      fx('cabinet', 13.6, -12, 0.8, 2.0, 4, '#9aa2ad'),
      ...[-7, -1, 5].map((x) => fx('bench', x, 2, 4, 0.5, 0.8, '#6c7a92')),
      ...[6, 9, 12].map((z) => fx('atm', -15.4, z, 0.9, 2.0, 1.2, '#c9ced6', { face: 'e' })),
      fx('pillar', -8, 7.5, 1.2, 4, 1.2, '#d9d2c3'),
      fx('pillar', 8, 7.5, 1.2, 4, 1.2, '#d9d2c3'),
      fx('counter', 10, 11.5, 2.5, 1.1, 1.2, '#d9d2c3'),
      fx('desk', 1, 8, 3, 1.0, 1.0, '#7d6a5a'),
    ],
    cams: [
      wall(H, 'n', -4, 1),
      wall(H, 's', -6, 1),
      wall(H, 'w', -2, 1),
      wall(H, 'e', 4, 1),
      dome(-3, -3, 1),
      dome(3, 11, 2, { speed: -0.8 }),
      rail(-13, 4.5, 13, 4.5, 3),
      wall(H, 'n', 10, 4),
      dome(-5, -12.5, 5),
      wall(H, 'e', -6, 6),
      wall(H, 's', 8, 7),
      dome(9, -3, 8, { speed: 0.9 }),
    ],
    trackers: [tracker(H, 'nw', 2), tracker(H, 'se', 4), tracker(H, 'ne', 6)],
    guardSpawns: [
      [14, -15],
      [-14, 14],
      [14, 14],
      [0, -14.5],
    ],
    maxGuards: 8,
    spawn: [0, 13],
    exit: 12, // 금고 반대편 (북동쪽)
  };
})();

/**
 * 백화점: 서관(패션·화장품)과 동관(리빙·식품) 쌍둥이 빌딩.
 * 두 건물 사이(x -3~3)는 건물 밖이라 지나갈 수 없고, 가운데 폭 2.4m 연결 통로 하나로만 오간다.
 * 통로 위 돔 카메라가 통로를 주기적으로 훑는다.
 */
const DEPARTMENT: Venue = (() => {
  const H = 22;
  const G = 3; // 건물 사이 간격의 절반 (x -3~3)
  const C = 1.2; // 연결 통로 폭의 절반 (z -1.2~1.2, 경비원·길찾기 격자도 지나갈 수 있는 최소 폭)
  const gap = (z1: number, z2: number): Box => ({
    min: [-G, 0, z1],
    max: [G, 4, z2], // 충돌·시야 가림은 4m (점프로 못 넘음). 보이는 벽은 외벽처럼 낮게 그린다
    style: 'gap',
    color: '#1b2132',
    occludes: true,
  });
  return {
    id: 'department',
    name: '백화점',
    sign: 'DEPARTMENT STORE',
    blurb: '쌍둥이 빌딩을 잇는 좁은 연결 통로가 단 하나. 통로를 비추는 카메라를 피해 건너야 한다.',
    half: H,
    floor: { style: 'marble', base: '#57514d', alt: '#5f5854', line: '#776d66' },
    wall: '#6e6560',
    boxes: [
      gap(-H, -C),
      gap(C, H),
      // 서관: 북쪽 벽 부티크 진열장, 화장품 매대 4곳, 에스컬레이터, 기둥
      fx('shelf', -17, -19.6, 7, 2.0, 1.2, '#e6dfd6'),
      fx('shelf', -8, -19.6, 7, 2.0, 1.2, '#e6dfd6'),
      ...[-16.5, -8.5].flatMap((x) => [
        fx('counter', x, -11, 3, 1.0, 3, '#e9d9cf'),
        fx('counter', x, -3, 3, 1.0, 3, '#e9d9cf'),
      ]),
      fx('pillar', -12.5, 7.5, 2.4, 1.5, 7, '#9aa3b2'), // 에스컬레이터
      fx('pillar', -18, 4, 1.2, 4, 1.2, '#d8cfc4'),
      fx('pillar', -7, 12, 1.2, 4, 1.2, '#d8cfc4'),
      fx('bench', -18, 15, 3, 0.5, 0.8, '#6c7a92', { occludes: false }),
      fx('plant', -5, 18.5, 1, 1.2, 1, '#5f8a5a', { occludes: false }),
      // 동관: 진열대 통로, 냉장 코너, 계산대, 기둥
      ...[8, 13, 18].map((x) => fx('shelf', x, -9, 1.2, 2.0, 8, '#dfe3ea')),
      ...[8, 13].map((x) => fx('shelf', x, 9, 1.2, 2.0, 8, '#dfe3ea')),
      fx('fridge', 20.8, 6, 1.2, 2.2, 10, '#cfd8e3', { face: 'w' }),
      fx('pillar', 18, 15, 1.2, 4, 1.2, '#d8cfc4'),
      fx('counter', 12, 18.5, 4, 1.0, 1.0, '#b9c3d6'),
      fx('plant', 5, -19, 1, 1.2, 1, '#5f8a5a', { occludes: false }),
    ],
    cams: [
      wall(H, 'n', -12.5, 1),
      wall(H, 's', 13, 1),
      wall(H, 'w', -4, 1),
      wall(H, 'e', -4, 1),
      dome(0, 0, 1, { range: 7, speed: 0.7 }), // 연결 통로 위
      dome(-12.5, -7, 1),
      dome(13, 0, 2, { speed: -0.8 }),
      rail(-20, 13, -5, 13, 3),
      wall(H, 'n', 13, 3),
      wall(H, 's', -17, 4),
      dome(16, 14, 5, { speed: 0.85 }),
      wall(H, 'w', 12, 6),
      rail(5, -16, 20, -16, 7),
      wall(H, 'e', -14, 7),
      dome(-17, -15, 8, { speed: -0.9 }),
      wall(H, 'n', -6, 9),
    ],
    trackers: [tracker(H, 'nw', 2), tracker(H, 'se', 4), tracker(H, 'ne', 6), tracker(H, 'sw', 8)],
    guardSpawns: [
      [-20, -16],
      [20, -20],
      [20, 20],
      [10.5, 1],
    ],
    maxGuards: 10,
    spawn: [-12.5, 19.5],
    exit: 17,
  };
})();

export const VENUES: Record<VenueId, Venue> = {
  mart: MART,
  convenience: CONVENIENCE,
  restaurant: RESTAURANT,
  cafe: CAFE,
  bank: BANK,
  department: DEPARTMENT,
};

export const VENUE_ORDER: VenueId[] = ['mart', 'convenience', 'restaurant', 'cafe', 'bank', 'department'];
