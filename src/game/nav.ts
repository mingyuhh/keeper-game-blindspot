// 경비원 길찾기: 1m 격자 위 A* + 직선 시야(LOS) 검사로 경로 다듬기. 매장이 바뀌면 buildNav 로 다시 만든다.
import { GUARD } from './config';
import type { Box } from './venues';

const MAX_N = 48; // 가장 큰 매장(40m)보다 넉넉하게
const INFLATE = GUARD.radius + 0.12; // 장애물을 경비원 몸 두께만큼 부풀려 본다

let N = 40;
let ORIGIN = -20;
let BOXES: Box[] = [];
const blocked = new Uint8Array(MAX_N * MAX_N);

function distToBoxXZ(x: number, z: number, minX: number, minZ: number, maxX: number, maxZ: number) {
  const dx = Math.max(minX - x, 0, x - maxX);
  const dz = Math.max(minZ - z, 0, z - maxZ);
  return Math.hypot(dx, dz);
}

export function buildNav(boxes: Box[], half: number) {
  BOXES = boxes;
  N = Math.min(MAX_N, Math.ceil(half * 2));
  ORIGIN = -half;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = ORIGIN + i + 0.5;
      const z = ORIGIN + j + 0.5;
      let b = Math.abs(x) > half - GUARD.radius || Math.abs(z) > half - GUARD.radius;
      for (const box of boxes) {
        if (distToBoxXZ(x, z, box.min[0], box.min[2], box.max[0], box.max[2]) < INFLATE) b = true;
      }
      blocked[j * N + i] = b ? 1 : 0;
    }
  }
}

/** (sx,sz)에서 걸어서 닿는 모든 빈 칸의 중심 (상하좌우로 이어진 칸만) */
export function reachableFree(sx: number, sz: number): { x: number; z: number }[] {
  const seen = new Uint8Array(N * N);
  const start = cellOf(sz) * N + cellOf(sx);
  if (blocked[start]) return [];
  const queue = [start];
  seen[start] = 1;
  const out: { x: number; z: number }[] = [];
  for (let q = 0; q < queue.length; q++) {
    const n = queue[q];
    const i = n % N;
    const j = (n - i) / N;
    out.push({ x: centerOf(i), z: centerOf(j) });
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const nb = nj * N + ni;
      if (seen[nb] || blocked[nb]) continue;
      seen[nb] = 1;
      queue.push(nb);
    }
  }
  return out;
}

/** 클릭한 지점이 집기 안(또는 너무 붙은 곳)이면 가장 가까운 빈 칸 중심을, 아니면 그 지점을 돌려준다 */
export function nearestFree(x: number, z: number): { x: number; z: number } {
  const ci = cellOf(x);
  const cj = cellOf(z);
  if (!blocked[cj * N + ci]) return { x, z };
  let best: { x: number; z: number } | null = null;
  let bestD = Infinity;
  for (let r = 1; r <= 8 && !best; r++) {
    for (let j = cj - r; j <= cj + r; j++) {
      for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue; // 이번 고리만
        if (i < 0 || j < 0 || i >= N || j >= N || blocked[j * N + i]) continue;
        const d = Math.hypot(centerOf(i) - x, centerOf(j) - z);
        if (d < bestD) {
          bestD = d;
          best = { x: centerOf(i), z: centerOf(j) };
        }
      }
    }
  }
  return best ?? { x, z };
}

/** 디버그·검증용: 칸이 막혔는지 */
export function isBlockedAt(x: number, z: number) {
  return blocked[cellOf(z) * N + cellOf(x)] === 1;
}

const cellOf = (v: number) => Math.max(0, Math.min(N - 1, Math.floor(v - ORIGIN)));
const centerOf = (c: number) => ORIGIN + c + 0.5;

/** 선분 a→b 가 (부풀린) 장애물에 막히지 않는가. 경비원은 점프를 못 하므로 높이는 보지 않는다. */
export function clearLine(ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  for (const box of BOXES) {
    let tNear = 0;
    let tFar = 1;
    const mins = [box.min[0] - GUARD.radius, box.min[2] - GUARD.radius];
    const maxs = [box.max[0] + GUARD.radius, box.max[2] + GUARD.radius];
    const o = [ax, az];
    const d = [dx, dz];
    let hit = true;
    for (let k = 0; k < 2; k++) {
      if (Math.abs(d[k]) < 1e-9) {
        if (o[k] < mins[k] || o[k] > maxs[k]) {
          hit = false;
          break;
        }
      } else {
        const t1 = (mins[k] - o[k]) / d[k];
        const t2 = (maxs[k] - o[k]) / d[k];
        tNear = Math.max(tNear, Math.min(t1, t2));
        tFar = Math.min(tFar, Math.max(t1, t2));
        if (tNear > tFar) {
          hit = false;
          break;
        }
      }
    }
    if (hit) return false;
  }
  return true;
}

// --- A* (이진 힙) ---
const g = new Float32Array(MAX_N * MAX_N);
const from = new Int32Array(MAX_N * MAX_N);
const stamp = new Uint32Array(MAX_N * MAX_N); // 탐색 회차 표시 (배열 초기화 생략용)
const closed = new Uint32Array(MAX_N * MAX_N);
let run = 0;
const heap: number[] = [];
const heapF: number[] = [];

function push(node: number, f: number) {
  heap.push(node);
  heapF.push(f);
  let i = heap.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heapF[p] <= heapF[i]) break;
    [heap[p], heap[i]] = [heap[i], heap[p]];
    [heapF[p], heapF[i]] = [heapF[i], heapF[p]];
    i = p;
  }
}

function pop(): number {
  const top = heap[0];
  const lastN = heap.pop()!;
  const lastF = heapF.pop()!;
  if (heap.length > 0) {
    heap[0] = lastN;
    heapF[0] = lastF;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1;
      const r = l + 1;
      let m = i;
      if (l < heap.length && heapF[l] < heapF[m]) m = l;
      if (r < heap.length && heapF[r] < heapF[m]) m = r;
      if (m === i) break;
      [heap[m], heap[i]] = [heap[i], heap[m]];
      [heapF[m], heapF[i]] = [heapF[i], heapF[m]];
      i = m;
    }
  }
  return top;
}

const DIRS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/** (sx,sz) → (gx,gz) 경로. 월드 좌표 점 목록(출발 칸 제외, 마지막은 목표 지점 그대로). 못 찾으면 null. */
export function findPath(sx: number, sz: number, gx: number, gz: number): { x: number; z: number }[] | null {
  run++;
  heap.length = 0;
  heapF.length = 0;
  const si = cellOf(sx);
  const sj = cellOf(sz);
  const gi = cellOf(gx);
  const gj = cellOf(gz);
  const start = sj * N + si;
  const goal = gj * N + gi;
  const passable = (n: number) => n === goal || n === start || !blocked[n];
  const h = (i: number, j: number) => {
    const dx = Math.abs(i - gi);
    const dz = Math.abs(j - gj);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };

  stamp[start] = run;
  g[start] = 0;
  from[start] = -1;
  push(start, h(si, sj));

  let found = false;
  let expanded = 0;
  while (heap.length > 0 && expanded < N * N) {
    const cur = pop();
    if (closed[cur] === run) continue;
    closed[cur] = run;
    expanded++;
    if (cur === goal) {
      found = true;
      break;
    }
    const ci = cur % N;
    const cj = (cur - ci) / N;
    for (const [di, dj, cost] of DIRS) {
      const ni = ci + di;
      const nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const nb = nj * N + ni;
      if (!passable(nb) || closed[nb] === run) continue;
      // 대각선 이동 시 모서리 깎기 금지
      if (di !== 0 && dj !== 0 && (!passable(cj * N + ni) || !passable(nj * N + ci))) continue;
      const ng = g[cur] + cost;
      if (stamp[nb] !== run || ng < g[nb]) {
        stamp[nb] = run;
        g[nb] = ng;
        from[nb] = cur;
        push(nb, ng + h(ni, nj));
      }
    }
  }
  if (!found) return null;

  const pts: { x: number; z: number }[] = [];
  for (let n = from[goal]; n !== -1 && n !== start; n = from[n]) {
    const i = n % N;
    pts.push({ x: centerOf(i), z: centerOf((n - i) / N) });
  }
  pts.reverse();
  pts.push({ x: gx, z: gz });
  return pts;
}
