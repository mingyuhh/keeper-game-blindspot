// CCTV 감시 구역 렌더링
//  1) applyCctvTint: 바닥·장애물 머티리얼에 셰이더를 주입해, 카메라 시야 원뿔 안이면서
//     장애물에 가리지 않은 표면을 파스텔 주황으로 칠한다. (장애물 뒤 그림자 = 사각지대)
//  2) 원뿔 메시: 렌즈에서 뻗어 나오는 반투명 빛줄기
import {
  CanvasTexture,
  ConeGeometry,
  DoubleSide,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import {
  MAX_BOXES,
  MAX_CAMS,
  TRACK_COLOR,
  TRACK_HOT_COLOR,
  ZONE_COLOR,
  ZONE_HOT_COLOR,
  ZONE_OPACITY,
} from '../game/config';
import type { CamState } from '../game/runtime';
import type { Box, Venue } from '../game/venues';
import { toyColor } from './toy';

// 모든 틴트 머티리얼이 같은 uniform 객체를 참조하므로, 여기 값만 바꾸면 전부 갱신된다.
export const cctvUniforms = {
  uCamCount: { value: 0 },
  uCamPos: { value: Array.from({ length: MAX_CAMS }, () => new Vector3()) },
  uCamDir: { value: Array.from({ length: MAX_CAMS }, () => new Vector3(0, -1, 0)) },
  // cos(반각), 거리, 표시강도, 포착(0..1, 추적 CCTV면 +2)
  uCamParams: { value: Array.from({ length: MAX_CAMS }, () => new Vector4(1, 0, 0, 0)) },
  uBoxCount: { value: 0 },
  uBoxMin: { value: Array.from({ length: MAX_BOXES }, () => new Vector3()) },
  uBoxMax: { value: Array.from({ length: MAX_BOXES }, () => new Vector3()) },
  uZoneColor: { value: new Vector3(...ZONE_COLOR) },
  uHotColor: { value: new Vector3(...ZONE_HOT_COLOR) },
  uTrackColor: { value: new Vector3(...TRACK_COLOR) },
  uTrackHotColor: { value: new Vector3(...TRACK_HOT_COLOR) },
  uZoneOpacity: { value: ZONE_OPACITY },
  uCctvTime: { value: 0 },
};

let lastOccluders: Box[] | null = null;

export function setOccluders(boxes: Box[]) {
  lastOccluders = boxes;
  const n = Math.min(boxes.length, MAX_BOXES);
  cctvUniforms.uBoxCount.value = n;
  for (let i = 0; i < n; i++) {
    cctvUniforms.uBoxMin.value[i].set(...boxes[i].min);
    cctvUniforms.uBoxMax.value[i].set(...boxes[i].max);
  }
}
export function syncCctvUniforms(cams: CamState[], occluders: Box[], time: number) {
  if (occluders !== lastOccluders) setOccluders(occluders);
  const n = Math.min(cams.length, MAX_CAMS);
  cctvUniforms.uCamCount.value = n;
  for (let i = 0; i < n; i++) {
    const c = cams[i];
    cctvUniforms.uCamPos.value[i].copy(c.pos);
    cctvUniforms.uCamDir.value[i].copy(c.dir);
    cctvUniforms.uCamParams.value[i].set(Math.cos(c.half), c.range, c.alpha, c.hot + (c.def.kind === 'tracker' ? 2 : 0));
  }
  cctvUniforms.uCctvTime.value = time;
}

// runtime.ts 의 camSees / segmentHitsBox 와 같은 판정식
const FRAG_HEADER = /* glsl */ `
#define CCTV_MAX_CAMS ${MAX_CAMS}
#define CCTV_MAX_BOXES ${MAX_BOXES}
uniform int uCamCount;
uniform vec3 uCamPos[CCTV_MAX_CAMS];
uniform vec3 uCamDir[CCTV_MAX_CAMS];
uniform vec4 uCamParams[CCTV_MAX_CAMS];
uniform int uBoxCount;
uniform vec3 uBoxMin[CCTV_MAX_BOXES];
uniform vec3 uBoxMax[CCTV_MAX_BOXES];
uniform vec3 uZoneColor;
uniform vec3 uHotColor;
uniform vec3 uTrackColor;
uniform vec3 uTrackHotColor;
uniform float uZoneOpacity;
uniform float uCctvTime;
varying vec3 vCctvWorld;

bool cctvBlocked(vec3 o, vec3 d) {
  vec3 dd = vec3(
    abs(d.x) < 1e-5 ? 1e-5 : d.x,
    abs(d.y) < 1e-5 ? 1e-5 : d.y,
    abs(d.z) < 1e-5 ? 1e-5 : d.z);
  vec3 inv = 1.0 / dd;
  for (int j = 0; j < CCTV_MAX_BOXES; j++) {
    if (j >= uBoxCount) break;
    vec3 t1 = (uBoxMin[j] - o) * inv;
    vec3 t2 = (uBoxMax[j] - o) * inv;
    vec3 tn = min(t1, t2);
    vec3 tf = max(t1, t2);
    float tNear = max(max(tn.x, tn.y), tn.z);
    float tFar = min(min(tf.x, tf.y), tf.z);
    if (tFar >= max(tNear, 0.0) && tNear < 0.998) return true;
  }
  return false;
}

vec3 cctvApply(vec3 base, vec3 wp) {
  vec3 outC = base;
  for (int i = 0; i < CCTV_MAX_CAMS; i++) {
    if (i >= uCamCount) break;
    vec4 prm = uCamParams[i];
    if (prm.z < 0.001) continue;
    vec3 d = wp - uCamPos[i];
    float dist = length(d);
    if (dist > prm.y) continue;
    float c = dot(d / dist, uCamDir[i]);
    if (c < prm.x) continue;
    if (cctvBlocked(uCamPos[i], d)) continue;
    float inner = c - prm.x;
    float edge = smoothstep(0.0, 0.0025, inner) * (1.0 - smoothstep(prm.y - 0.25, prm.y, dist));
    float rim = max(1.0 - smoothstep(0.002, 0.009, inner), 1.0 - smoothstep(0.0, 0.45, prm.y - dist));
    float scan = 0.5 + 0.5 * sin(dist * 3.0 - uCctvTime * 5.0);
    float tracker = step(1.5, prm.w); // 추적 CCTV는 파스텔 빨강
    float hot = prm.w - 2.0 * tracker;
    vec3 col = mix(mix(uZoneColor, uTrackColor, tracker), mix(uHotColor, uTrackHotColor, tracker), hot);
    float a = prm.z * edge * (uZoneOpacity + 0.07 * scan + 0.32 * rim);
    outC = mix(outC, col, clamp(a, 0.0, 0.95));
  }
  return outC;
}
`;

export function applyCctvTint<T extends MeshStandardMaterial>(material: T): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, cctvUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', 'varying vec3 vCctvWorld;\n#include <common>')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvCctvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `${FRAG_HEADER}\n#include <common>`)
      // 색공간 변환 뒤, 안개 앞에서 섞는다 → 주황색이 톤매핑 영향 없이 그대로 보임
      .replace(
        '#include <fog_fragment>',
        'gl_FragColor.rgb = cctvApply(gl_FragColor.rgb, vCctvWorld);\n#include <fog_fragment>',
      );
  };
  material.customProgramCacheKey = () => 'cctv-tint-v2';
  return material;
}

// 꼭짓점이 원점, 밑면이 -Y 방향 1 거리에 있는 열린 원뿔. scale (r, 길이, r) 로 크기 조절.
export const CONE_GEOMETRY = new ConeGeometry(1, 1, 48, 1, true).translate(0, -0.5, 0);

export function createConeMaterial() {
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: new Vector3(...ZONE_COLOR) },
      uOpacity: { value: 0.16 },
    },
    vertexShader: /* glsl */ `
      varying float vFade;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vFade = clamp(-position.y, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vFade;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(1.0 - facing, 1.6);
        float along = (1.0 - smoothstep(0.6, 1.0, vFade)) * (0.55 + 0.45 * (1.0 - vFade));
        gl_FragColor = vec4(uColor, uOpacity * along * (0.35 + 0.9 * rim));
      }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
}

/** 매장 바닥 텍스처: 비닐 타일(마트) · 작은 타일(편의점) · 원목 마루(식당·카페) · 대리석(은행) */
export function makeFloorTexture(venue: Venue) {
  // 바닥은 화면을 가장 많이 차지하므로 색감 보정을 약하게
  const base = toyColor(venue.floor.base, 0.35);
  const alt = toyColor(venue.floor.alt, 0.35);
  const line = toyColor(venue.floor.line, 0.35);
  const style = venue.floor.style;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  let tileMeters = 4; // 텍스처 한 장이 덮는 바닥 크기(m)

  if (style === 'vinyl' || style === 'tile') {
    const n = style === 'vinyl' ? 4 : 8; // 한 장(4m) 안의 타일 수 → 1m / 0.5m 타일
    const c = size / n;
    g.fillStyle = alt;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if ((i + j) % 2 === 0) g.fillRect(i * c, j * c, c, c);
    g.strokeStyle = line;
    g.lineWidth = style === 'vinyl' ? 2 : 3;
    g.beginPath();
    for (let k = 0; k <= n; k++) {
      g.moveTo(k * c, 0);
      g.lineTo(k * c, size);
      g.moveTo(0, k * c);
      g.lineTo(size, k * c);
    }
    g.stroke();
  } else if (style === 'plank') {
    tileMeters = 6;
    const rows = 12;
    const h = size / rows;
    for (let r = 0; r < rows; r++) {
      const off = ((r * 37) % 5) * (size / 5);
      g.fillStyle = r % 2 ? alt : base;
      g.fillRect(0, r * h, size, h);
      g.strokeStyle = line;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, r * h);
      g.lineTo(size, r * h);
      for (let k = 0; k < 3; k++) {
        const x = (off + k * (size / 2.2)) % size;
        g.moveTo(x, r * h);
        g.lineTo(x, (r + 1) * h);
      }
      g.stroke();
      // 나뭇결
      g.strokeStyle = 'rgba(0,0,0,0.08)';
      g.lineWidth = 1;
      for (let k = 0; k < 3; k++) {
        const y = r * h + h * (0.25 + 0.25 * k);
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(size * 0.3, y + 3, size * 0.6, y - 3, size, y);
        g.stroke();
      }
    }
  } else {
    // 대리석: 큰 타일 + 옅은 결
    tileMeters = 6;
    const n = 3;
    const c = size / n;
    g.fillStyle = alt;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if ((i + j) % 2 === 0) g.fillRect(i * c, j * c, c, c);
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = 2;
    for (let k = 0; k < 14; k++) {
      const x0 = (k * 97) % size;
      const y0 = (k * 53) % size;
      g.beginPath();
      g.moveTo(x0, y0);
      g.bezierCurveTo(x0 + 60, y0 + 30, x0 + 90, y0 + 120, x0 + 160, y0 + 140);
      g.stroke();
    }
    g.strokeStyle = line;
    g.lineWidth = 3;
    g.beginPath();
    for (let k = 0; k <= n; k++) {
      g.moveTo(k * c, 0);
      g.lineTo(k * c, size);
      g.moveTo(0, k * c);
      g.lineTo(size, k * c);
    }
    g.stroke();
  }

  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  const rep = (venue.half * 2) / tileMeters;
  tex.repeat.set(rep, rep);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
