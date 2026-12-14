// 매장 렌더링: 바닥·외벽·간판·keeper 배너·집기(진열대, 냉장고, 테이블 등)
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Group, MeshBasicMaterial, MeshStandardMaterial, SRGBColorSpace, type Texture } from 'three';
import { EXIT, WALL_HEIGHT, WALL_THICKNESS } from '../game/config';
import type { Box, Side, Venue } from '../game/venues';
import { applyCctvTint, makeFloorTexture } from '../three/cctvMaterial';
import { skinTexture, type SkinKind } from '../three/fixtureTextures';
import { toyColor, useOutlines } from '../three/toy';
import { KEEPER_BANNER_ASPECT, keeperBannerMat } from '../three/keeper';
import { ExitDoor } from './ExitDoor';
import { RBox } from './RBox';

type V3 = [number, number, number];

interface MatOpts {
  map?: Texture;
  emissive?: number; // 텍스처를 스스로 빛나게 (냉장고 조명 등)
  roughness?: number;
  metalness?: number;
}

// 모든 집기 머티리얼은 CCTV 틴트 셰이더를 공유하므로 색·텍스처 조합별로 한 번만 만든다
const matCache = new Map<string, MeshStandardMaterial>();
function mat(color: string, o: MatOpts = {}) {
  const key = `${color}|${o.map?.uuid ?? ''}|${o.emissive ?? 0}|${o.roughness ?? 0.92}|${o.metalness ?? 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = applyCctvTint(
      new MeshStandardMaterial({
        color: o.map ? '#ffffff' : toyColor(color), // 장난감 색감 (텍스처는 그대로)
        map: o.map ?? null,
        roughness: o.roughness ?? 0.92, // 무광
        metalness: o.metalness ?? 0,
        emissive: o.emissive ? '#ffffff' : '#000000',
        emissiveMap: o.emissive ? (o.map ?? null) : null,
        emissiveIntensity: o.emissive ?? 0,
      }),
    );
    matCache.set(key, m);
  }
  return m;
}

function skin(kind: SkinKind, faceWidth: number, unit: number, emissive = 0) {
  return mat('#ffffff', { map: skinTexture(kind, Math.max(1, Math.round(faceWidth / unit)), 1), emissive });
}

// BoxGeometry 면 순서: +x, -x, +y, -y, +z, -z
const FACE_INDEX: Record<Side, number> = { e: 0, w: 1, s: 4, n: 5 };

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
}

function Fixture({ b, venue }: { b: Box; venue: Venue }) {
  const w = b.max[0] - b.min[0];
  const h = b.max[1] - b.min[1];
  const d = b.max[2] - b.min[2];
  const cx = (b.min[0] + b.max[0]) / 2;
  const cz = (b.min[2] + b.max[2]) / 2;
  const alongZ = d > w; // 긴 방향
  const plain = mat(b.color);

  // 한 상자에 면별 머티리얼을 입히는 경우
  const boxWith = (faces: Partial<Record<number, MeshStandardMaterial>>) => {
    const arr = [0, 1, 2, 3, 4, 5].map((i) => faces[i] ?? plain);
    return (
      <mesh position={[cx, h / 2, cz]} material={arr} castShadow receiveShadow>
        <RBox args={[w, h, d]} />
      </mesh>
    );
  };

  switch (b.style) {
    case 'shelf': {
      const kind: SkinKind = venue.id === 'cafe' ? 'books' : 'products';
      const s = skin(kind, alongZ ? d : w, kind === 'books' ? 1.6 : 2);
      return boxWith(alongZ ? { 0: s, 1: s } : { 4: s, 5: s });
    }
    case 'fridge': {
      const face = b.face ?? 's';
      const width = face === 'e' || face === 'w' ? d : w;
      return boxWith({ [FACE_INDEX[face]]: skin('fridge', width, 1.6, 0.35) });
    }
    case 'freezer':
      return boxWith({ 2: skin('freezer', w, 2, 0.2) });
    case 'display':
      return venue.id === 'cafe' ? boxWith({ 4: skin('pastry', w, 3, 0.15) }) : boxWith({ 2: skin('produce', w, 3.5) });
    case 'atm':
      return boxWith({ [FACE_INDEX[b.face ?? 's']]: skin('atm', 1, 1, 0.25) });
    case 'vault':
      return boxWith({ [FACE_INDEX[b.face ?? 's']]: skin('vault', 1, 1) });
    case 'cabinet': {
      const s = skin('drawers', alongZ ? d : w, 1.3);
      return boxWith(alongZ ? { 0: s, 1: s } : { 4: s, 5: s });
    }
    case 'stove':
      return boxWith({ 2: skin('stove', w, 2.5) });
    case 'counter': {
      const top = mat(shade(b.color, 1.12), { roughness: 0.5 });
      return (
        <group>
          <mesh position={[cx, (h - 0.06) / 2, cz]} material={mat(shade(b.color, 0.86))} castShadow receiveShadow>
            <RBox args={[w - 0.08, h - 0.06, d - 0.08]} />
          </mesh>
          <mesh position={[cx, h - 0.03, cz]} material={top} castShadow receiveShadow>
            <RBox args={[w, 0.06, d]} />
          </mesh>
        </group>
      );
    }
    case 'table': {
      const leg = mat('#5b4636');
      const ix = w / 2 - 0.12;
      const iz = d / 2 - 0.12;
      return (
        <group position={[cx, 0, cz]}>
          <mesh position={[0, h - 0.04, 0]} material={plain} castShadow receiveShadow>
            <RBox args={[w, 0.08, d]} />
          </mesh>
          {[
            [ix, iz],
            [-ix, iz],
            [ix, -iz],
            [-ix, -iz],
          ].map(([x, z], i) => (
            <mesh key={i} position={[x, (h - 0.08) / 2, z]} material={leg} castShadow>
              <RBox args={[0.08, h - 0.08, 0.08]} />
            </mesh>
          ))}
        </group>
      );
    }
    case 'sofa':
    case 'booth': {
      // 등받이는 앉는 방향(face)의 반대편, 팔걸이는 긴 방향 양 끝
      const face = b.face ?? 's';
      const back = 0.26;
      const seatH = b.style === 'booth' ? h * 0.4 : h * 0.55;
      const nx = face === 'e' ? 1 : face === 'w' ? -1 : 0;
      const nz = face === 's' ? 1 : face === 'n' ? -1 : 0;
      const backPos: V3 = [cx - nx * (w / 2 - back / 2), h / 2, cz - nz * (d / 2 - back / 2)];
      const backSize: V3 = nx !== 0 ? [back, h, d] : [w, h, back];
      const seatPos: V3 = [cx + nx * (back / 2), seatH / 2, cz + nz * (back / 2)];
      const seatSize: V3 = nx !== 0 ? [w - back, seatH, d - 0.4] : [w - 0.4, seatH, d - back];
      const arm = mat(shade(b.color, 0.85));
      const armH = b.style === 'booth' ? h * 0.55 : h * 0.8;
      const arms: V3[] =
        nx !== 0
          ? [
              [cx, armH / 2, b.min[2] + 0.1],
              [cx, armH / 2, b.max[2] - 0.1],
            ]
          : [
              [b.min[0] + 0.1, armH / 2, cz],
              [b.max[0] - 0.1, armH / 2, cz],
            ];
      const armSize: V3 = nx !== 0 ? [w, armH, 0.2] : [0.2, armH, d];
      return (
        <group>
          <mesh position={backPos} material={arm} castShadow receiveShadow>
            <RBox args={backSize} />
          </mesh>
          <mesh position={seatPos} material={plain} castShadow receiveShadow>
            <RBox args={seatSize} />
          </mesh>
          {arms.map((p, i) => (
            <mesh key={i} position={p} material={arm} castShadow>
              <RBox args={armSize} />
            </mesh>
          ))}
        </group>
      );
    }
    case 'plant':
      return (
        <group position={[cx, 0, cz]}>
          <mesh position={[0, 0.28, 0]} material={mat('#d9b38c')} castShadow receiveShadow>
            <cylinderGeometry args={[0.34, 0.26, 0.56, 16]} />
          </mesh>
          <mesh position={[0, 1.0, 0]} material={plain} castShadow>
            <icosahedronGeometry args={[0.55, 1]} />
          </mesh>
          <mesh position={[0.1, 1.45, -0.05]} material={mat(shade(b.color, 1.15))} castShadow>
            <icosahedronGeometry args={[0.38, 1]} />
          </mesh>
        </group>
      );
    case 'bench': {
      const leg = mat('#4b5566');
      const lx = alongZ ? 0 : w / 2 - 0.3;
      const lz = alongZ ? d / 2 - 0.3 : 0;
      return (
        <group position={[cx, 0, cz]}>
          <mesh position={[0, h - 0.06, 0]} material={plain} castShadow receiveShadow>
            <RBox args={[w, 0.12, d]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[lx * s, (h - 0.12) / 2, lz * s]} material={leg} castShadow>
              <RBox args={[alongZ ? w - 0.1 : 0.12, h - 0.12, alongZ ? 0.12 : d - 0.1]} />
            </mesh>
          ))}
        </group>
      );
    }
    case 'desk': {
      const panel = mat(shade(b.color, 0.85));
      const screen = mat('#1d2438', { roughness: 0.3 });
      return (
        <group position={[cx, 0, cz]}>
          <mesh position={[0, h - 0.03, 0]} material={plain} castShadow receiveShadow>
            <RBox args={[w, 0.06, d]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * (w / 2 - 0.03), (h - 0.06) / 2, 0]} material={panel} castShadow>
              <RBox args={[0.06, h - 0.06, d]} />
            </mesh>
          ))}
          <mesh position={[0, (h - 0.06) / 2, 0]} material={panel}>
            <RBox args={[w - 0.1, h - 0.06, 0.05]} />
          </mesh>
          <mesh position={[0, h + 0.25, 0]} material={screen} castShadow>
            <RBox args={[0.6, 0.38, 0.05]} />
          </mesh>
        </group>
      );
    }
    case 'gap': {
      // 쌍둥이 빌딩 사이 건물 밖: 바닥은 바깥 땅처럼 어둡게, 둘레엔 외벽처럼 낮게 자른 벽.
      // (충돌·CCTV 가림은 상자 높이 그대로라 넘거나 들여다볼 수 없다. 외벽에 닿는 면엔 벽을 세우지 않음)
      const T = 0.5;
      const lim = venue.half - 0.01;
      const slabs: [number, number, number, number][] = []; // 중심 x, z, 폭, 깊이
      if (b.min[0] > -lim) slabs.push([b.min[0] + T / 2, cz, T, d]);
      if (b.max[0] < lim) slabs.push([b.max[0] - T / 2, cz, T, d]);
      if (b.min[2] > -lim) slabs.push([cx, b.min[2] + T / 2, w, T]);
      if (b.max[2] < lim) slabs.push([cx, b.max[2] - T / 2, w, T]);
      const wallMat = mat(venue.wall, { roughness: 0.8 });
      return (
        <group>
          <mesh rotation-x={-Math.PI / 2} position={[cx, 0.015, cz]} material={mat(b.color, { roughness: 1 })}>
            <planeGeometry args={[w, d]} />
          </mesh>
          {slabs.map(([x, z, sw, sd], i) => (
            <mesh key={i} position={[x, WALL_HEIGHT / 2, z]} material={wallMat} castShadow receiveShadow>
              <RBox args={[sw, WALL_HEIGHT, sd]} />
            </mesh>
          ))}
        </group>
      );
    }
    case 'pillar':
    default:
      return boxWith({});
  }
}

export function makeSignTexture(v: Venue) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const g = canvas.getContext('2d')!;
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  const paint = () => {
    g.fillStyle = '#1f2638';
    g.fillRect(0, 0, 1024, 256);
    g.fillStyle = '#ff5c00';
    g.fillRect(0, 232, 1024, 24);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff4e6';
    g.font = '132px "Black Han Sans", sans-serif';
    g.fillText(v.name, 512, 104);
    g.fillStyle = '#c9d1e6';
    g.font = '600 34px "IBM Plex Sans KR", sans-serif';
    g.fillText(v.sign, 512, 196);
    tex.needsUpdate = true;
  };
  paint();
  // 웹폰트가 늦게 오면 다시 그린다
  document.fonts?.load('132px "Black Han Sans"').then(paint, () => undefined);
  return tex;
}

export function Arena({ venue }: { venue: Venue }) {
  const half = venue.half;
  const root = useRef<Group>(null);
  useOutlines(root, undefined, [venue]);
  const res = useMemo(() => {
    const floorTex = makeFloorTexture(venue);
    const floor = applyCctvTint(new MeshStandardMaterial({ map: floorTex, roughness: 0.9 }));
    const wall = applyCctvTint(new MeshStandardMaterial({ color: toyColor(venue.wall), roughness: 0.92 }));
    const signTex = makeSignTexture(venue);
    const sign = new MeshBasicMaterial({ map: signTex, toneMapped: false });
    return { floorTex, floor, wall, signTex, sign };
  }, [venue]);

  useEffect(
    () => () => {
      res.floorTex.dispose();
      res.floor.dispose();
      res.wall.dispose();
      res.signTex.dispose();
      res.sign.dispose();
    },
    [res],
  );

  const size = half * 2;
  const H = WALL_HEIGHT;
  const T = WALL_THICKNESS;
  // 북쪽 벽은 출구 문 자리를 비우고 두 토막으로
  const doorL = venue.exit - EXIT.width / 2;
  const doorR = venue.exit + EXIT.width / 2;
  const walls: { p: V3; s: V3 }[] = [
    { p: [(-(half + T) + doorL) / 2, H / 2, -(half + T / 2)], s: [doorL + half + T, H, T] },
    { p: [(doorR + half + T) / 2, H / 2, -(half + T / 2)], s: [half + T - doorR, H, T] },
    { p: [0, H / 2, half + T / 2], s: [size + T * 2, H, T] },
    { p: [-(half + T / 2), H / 2, 0], s: [T, H, size] },
    { p: [half + T / 2, H / 2, 0], s: [T, H, size] },
  ];

  // 외벽 안쪽 면의 keeper 배너 (벽마다 2장)
  const bh = H - 0.1;
  const bw = bh * KEEPER_BANNER_ASPECT;
  const inner = half - 0.01;
  const o = half * 0.45;
  const banners: { p: V3; r: number }[] = [-o, o].flatMap((t) => [
    { p: [t, H / 2, -inner] as V3, r: 0 },
    { p: [t, H / 2, inner] as V3, r: Math.PI },
    { p: [-inner, H / 2, t] as V3, r: Math.PI / 2 },
    { p: [inner, H / 2, t] as V3, r: -Math.PI / 2 },
  ]);

  const signW = Math.min(8, half * 0.5);
  const signH = signW / 4;
  const signY = H + 0.35 + signH / 2;

  return (
    <group ref={root}>
      {banners.map((b, i) => (
        <mesh key={`b${i}`} position={b.p} rotation-y={b.r} material={keeperBannerMat}>
          <planeGeometry args={[bw, bh]} />
        </mesh>
      ))}
      <mesh rotation-x={-Math.PI / 2} receiveShadow material={res.floor}>
        <planeGeometry args={[size, size]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.03}>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#1b2132" roughness={1} />
      </mesh>
      {walls.map((w, i) => (
        <mesh key={i} position={w.p} material={res.wall} castShadow receiveShadow>
          <RBox args={w.s} />
        </mesh>
      ))}

      {/* 북쪽 벽 위 간판 (주인공은 남쪽 입구에서 이쪽을 보고 시작) */}
      <group position={[0, 0, -(half + T / 2)]}>
        <mesh position={[0, signY, 0.06]} material={res.sign}>
          <planeGeometry args={[signW, signH]} />
        </mesh>
        <mesh position={[0, signY, 0]}>
          <RBox args={[signW + 0.2, signH + 0.2, 0.1]} />
          <meshStandardMaterial color="#2a3248" roughness={0.6} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * signW * 0.35, H + 0.2, 0]}>
            <RBox args={[0.1, 0.4, 0.1]} />
            <meshStandardMaterial color="#2a3248" />
          </mesh>
        ))}
      </group>

      <ExitDoor venue={venue} />

      {venue.boxes.map((b, i) => (
        <Fixture key={i} b={b} venue={venue} />
      ))}
    </group>
  );
}
