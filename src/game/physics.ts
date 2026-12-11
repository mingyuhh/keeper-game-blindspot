// 주인공 이동·점프·충돌 (물리 엔진 없이 단순한 키네마틱 방식)
import { Vector3 } from 'three';
import { PLAYER } from './config';
import type { Box, Circle } from './venues';

// 현재 매장의 바닥 절반 크기 (loadVenue 에서 설정)
let worldHalf = 20;
export function setWorldHalf(h: number) {
  worldHalf = h;
}

export interface PlayerState {
  pos: Vector3; // 발 위치
  vel: Vector3;
  onGround: boolean;
  groundY: number; // 발 아래 지면 높이 (공중에서도 계산)
  facing: number; // 바라보는 방향 (라디안)
  coyote: number; // 발판에서 떨어진 직후에도 잠깐 점프 허용
  jumpBuffer: number; // 착지 직전에 누른 점프도 인정
  landImpact: number; // 착지 순간 낙하 속도 (연출용)
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function lerpAngle(a: number, b: number, t: number) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * t;
}

export function createPlayer(): PlayerState {
  return {
    pos: new Vector3(),
    vel: new Vector3(),
    onGround: true,
    groundY: 0,
    facing: Math.PI,
    coyote: 0,
    jumpBuffer: 0,
    landImpact: 0,
  };
}

export function resetPlayer(p: PlayerState, facing: number, x = 0, z = 0) {
  p.pos.set(x, 0, z);
  p.vel.set(0, 0, 0);
  p.onGround = true;
  p.groundY = 0;
  p.facing = facing;
  p.coyote = 0;
  p.jumpBuffer = 0;
  p.landImpact = 0;
}

function overlapsXZ(x: number, z: number, r: number, b: Box) {
  const cx = clamp(x, b.min[0], b.max[0]);
  const cz = clamp(z, b.min[2], b.max[2]);
  const dx = x - cx;
  const dz = z - cz;
  return dx * dx + dz * dz < r * r;
}

/** 발 높이 y 이하에 있는 상자 윗면 중 가장 높은 것 (없으면 바닥 0) */
function groundHeightAt(x: number, z: number, y: number, boxes: Box[]) {
  let g = 0;
  for (const b of boxes) {
    if (b.max[1] <= y + 0.06 && b.max[1] > g && overlapsXZ(x, z, PLAYER.radius * 0.75, b)) g = b.max[1];
  }
  return g;
}

/** 원(주인공)과 상자의 XZ 평면 충돌을 밀어내기로 해소 */
function pushOutBox(p: PlayerState, b: Box, r: number) {
  const cx = clamp(p.pos.x, b.min[0], b.max[0]);
  const cz = clamp(p.pos.z, b.min[2], b.max[2]);
  let dx = p.pos.x - cx;
  let dz = p.pos.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return;

  if (d2 > 1e-9) {
    const d = Math.sqrt(d2);
    dx /= d;
    dz /= d;
    p.pos.x += dx * (r - d);
    p.pos.z += dz * (r - d);
    const vn = p.vel.x * dx + p.vel.z * dz;
    if (vn < 0) {
      p.vel.x -= vn * dx;
      p.vel.z -= vn * dz;
    }
    return;
  }

  // 중심이 상자 안으로 들어간 경우: 가장 얕은 쪽으로 밀어낸다
  const left = p.pos.x - b.min[0];
  const right = b.max[0] - p.pos.x;
  const back = p.pos.z - b.min[2];
  const front = b.max[2] - p.pos.z;
  const m = Math.min(left, right, back, front);
  if (m === left) {
    p.pos.x = b.min[0] - r;
    p.vel.x = Math.min(0, p.vel.x);
  } else if (m === right) {
    p.pos.x = b.max[0] + r;
    p.vel.x = Math.max(0, p.vel.x);
  } else if (m === back) {
    p.pos.z = b.min[2] - r;
    p.vel.z = Math.min(0, p.vel.z);
  } else {
    p.pos.z = b.max[2] + r;
    p.vel.z = Math.max(0, p.vel.z);
  }
}

export interface StepResult {
  jumped: boolean;
  landed: number; // 착지했으면 낙하 속도, 아니면 0
}

/** wishX/wishZ: 월드 기준 이동 방향 (길이 ≤ 1, 속도 배율 포함). 바라보는 방향(facing)은 호출하는 쪽이 정한다. */
export function stepPlayer(
  p: PlayerState,
  wishX: number,
  wishZ: number,
  jump: boolean,
  dt: number,
  boxes: Box[],
  circles: Circle[],
  speed = PLAYER.speed,
): StepResult {
  const R = PLAYER.radius;

  // 수평 가속
  const a = (p.onGround ? PLAYER.groundAccel : PLAYER.airAccel) * dt;
  let dvx = wishX * speed - p.vel.x;
  let dvz = wishZ * speed - p.vel.z;
  const dl = Math.hypot(dvx, dvz);
  if (dl > a) {
    dvx *= a / dl;
    dvz *= a / dl;
  }
  p.vel.x += dvx;
  p.vel.z += dvz;

  // 점프 (코요테 타임 + 입력 버퍼)
  p.coyote = p.onGround ? 0.1 : Math.max(0, p.coyote - dt);
  p.jumpBuffer = jump ? 0.12 : Math.max(0, p.jumpBuffer - dt);
  let jumped = false;
  if (p.jumpBuffer > 0 && (p.onGround || p.coyote > 0)) {
    p.vel.y = PLAYER.jumpVelocity;
    p.onGround = false;
    p.coyote = 0;
    p.jumpBuffer = 0;
    jumped = true;
  }

  p.vel.y -= PLAYER.gravity * dt;

  // 수평 이동 + 충돌
  p.pos.x += p.vel.x * dt;
  p.pos.z += p.vel.z * dt;
  for (const b of boxes) {
    if (p.pos.y >= b.max[1] - 0.03 || p.pos.y + PLAYER.height <= b.min[1]) continue;
    pushOutBox(p, b, R);
  }
  for (const c of circles) {
    if (p.pos.y >= c.top) continue;
    const dx = p.pos.x - c.x;
    const dz = p.pos.z - c.z;
    const d = Math.hypot(dx, dz);
    const min = R + c.r;
    if (d < min && d > 1e-6) {
      const nx = dx / d;
      const nz = dz / d;
      p.pos.x = c.x + nx * min;
      p.pos.z = c.z + nz * min;
      const vn = p.vel.x * nx + p.vel.z * nz;
      if (vn < 0) {
        p.vel.x -= vn * nx;
        p.vel.z -= vn * nz;
      }
    }
  }
  const lim = worldHalf - R;
  if (p.pos.x < -lim) {
    p.pos.x = -lim;
    p.vel.x = Math.max(0, p.vel.x);
  } else if (p.pos.x > lim) {
    p.pos.x = lim;
    p.vel.x = Math.min(0, p.vel.x);
  }
  if (p.pos.z < -lim) {
    p.pos.z = -lim;
    p.vel.z = Math.max(0, p.vel.z);
  } else if (p.pos.z > lim) {
    p.pos.z = lim;
    p.vel.z = Math.min(0, p.vel.z);
  }

  // 수직 이동 + 착지
  const ground = groundHeightAt(p.pos.x, p.pos.z, p.pos.y, boxes);
  p.groundY = ground;
  const wasGround = p.onGround;
  const vy = p.vel.y;
  p.pos.y += p.vel.y * dt;
  let landed = 0;
  if (p.pos.y <= ground) {
    p.pos.y = ground;
    if (!wasGround) landed = Math.max(0.001, -vy);
    p.vel.y = 0;
    p.onGround = true;
  } else {
    p.onGround = false;
  }
  if (landed) p.landImpact = landed;

  return { jumped, landed };
}
