// 매장 집기 앞면·윗면 텍스처 (캔버스로 그림). 메시 수를 늘리지 않고 진열대·냉장고 등을 표현한다.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

export type SkinKind =
  | 'products'
  | 'books'
  | 'fridge'
  | 'freezer'
  | 'produce'
  | 'atm'
  | 'vault'
  | 'drawers'
  | 'stove'
  | 'pastry';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PRODUCT_COLORS = ['#ff8a80', '#ffd180', '#fff59d', '#a5d6a7', '#80deea', '#9fa8da', '#f48fb1', '#ffab91', '#e6ee9c', '#b39ddb', '#ffffff'];
const BOOK_COLORS = ['#7b4b3a', '#3f5d7d', '#8c7a4f', '#5b7553', '#a0574d', '#d6c3a3', '#47404f', '#c28f5a'];
const FRUIT_COLORS = ['#ff6b5b', '#ffb347', '#ffe066', '#8fd16a', '#c77dff', '#ff8fab'];

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function draw(kind: SkinKind, g: CanvasRenderingContext2D, W: number, H: number) {
  const rand = rng(kind.length * 7919 + 17);
  switch (kind) {
    case 'products': {
      // 4단 진열대에 상품 상자·병
      g.fillStyle = '#e9edf2';
      g.fillRect(0, 0, W, H);
      const rows = 4;
      const top = H * 0.06;
      const rowH = (H * 0.86) / rows;
      for (let r = 0; r < rows; r++) {
        const base = top + rowH * (r + 1);
        let x = 4;
        while (x < W - 6) {
          const w = 10 + rand() * 22;
          const h = rowH * (0.45 + rand() * 0.42);
          g.fillStyle = PRODUCT_COLORS[Math.floor(rand() * PRODUCT_COLORS.length)];
          if (rand() < 0.3) {
            roundRect(g, x, base - h, w * 0.7, h, 4);
            g.fill();
            x += w * 0.7 + 3;
          } else {
            g.fillRect(x, base - h, w, h);
            g.fillStyle = 'rgba(255,255,255,0.45)';
            g.fillRect(x + 2, base - h * 0.7, w - 4, h * 0.18);
            x += w + 2;
          }
        }
        g.fillStyle = '#b8c0cc';
        g.fillRect(0, base, W, 5);
      }
      g.fillStyle = '#9aa3b0';
      g.fillRect(0, H * 0.92, W, H * 0.08);
      g.fillStyle = '#ff5c00'; // 가격표 띠
      for (let r = 0; r < rows; r++) g.fillRect(0, top + rowH * (r + 1) + 5, W, 2);
      break;
    }
    case 'books': {
      g.fillStyle = '#6b4f3f';
      g.fillRect(0, 0, W, H);
      const rows = 4;
      const rowH = H / rows;
      for (let r = 0; r < rows; r++) {
        const base = rowH * (r + 1) - 8;
        let x = 6;
        while (x < W - 8) {
          if (rand() < 0.08) {
            x += 18; // 빈칸
            continue;
          }
          const w = 6 + rand() * 9;
          const h = rowH * (0.55 + rand() * 0.3);
          g.fillStyle = BOOK_COLORS[Math.floor(rand() * BOOK_COLORS.length)];
          g.fillRect(x, base - h, w, h);
          x += w + 1;
        }
        g.fillStyle = '#4a372c';
        g.fillRect(0, base, W, 8);
      }
      break;
    }
    case 'fridge': {
      // 유리문 냉장고: 문틀 사이로 음료병, 위쪽 조명 띠
      g.fillStyle = '#223247';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#e8f3ff';
      g.fillRect(0, 0, W, H * 0.07);
      const rows = 5;
      const rowH = (H * 0.85) / rows;
      for (let r = 0; r < rows; r++) {
        const base = H * 0.09 + rowH * (r + 1);
        for (let x = 6; x < W - 6; x += 13) {
          const h = rowH * (0.55 + rand() * 0.3);
          g.fillStyle = PRODUCT_COLORS[Math.floor(rand() * PRODUCT_COLORS.length)];
          roundRect(g, x, base - h, 9, h, 3);
          g.fill();
        }
        g.fillStyle = 'rgba(200,220,240,0.5)';
        g.fillRect(0, base, W, 3);
      }
      g.fillStyle = 'rgba(190,225,255,0.18)'; // 유리 반사
      g.beginPath();
      g.moveTo(W * 0.1, H);
      g.lineTo(W * 0.35, 0);
      g.lineTo(W * 0.45, 0);
      g.lineTo(W * 0.2, H);
      g.fill();
      g.fillStyle = '#c9d3df'; // 문틀
      g.fillRect(0, 0, 6, H);
      g.fillRect(W / 2 - 3, 0, 6, H);
      g.fillRect(W - 6, 0, 6, H);
      g.fillRect(0, H - 10, W, 10);
      break;
    }
    case 'freezer': {
      g.fillStyle = '#cfe6f5';
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) {
        const w = 18 + rand() * 30;
        const h = 14 + rand() * 24;
        g.fillStyle = PRODUCT_COLORS[Math.floor(rand() * PRODUCT_COLORS.length)];
        g.fillRect(rand() * (W - w), rand() * (H - h), w, h);
      }
      g.fillStyle = 'rgba(235,248,255,0.55)'; // 성에 낀 유리
      g.fillRect(0, 0, W, H);
      g.strokeStyle = '#9fb4c6';
      g.lineWidth = 6;
      g.strokeRect(3, 3, W - 6, H - 6);
      g.beginPath();
      g.moveTo(W / 2, 0);
      g.lineTo(W / 2, H);
      g.stroke();
      break;
    }
    case 'produce': {
      // 과일·채소 매대 (윗면)
      g.fillStyle = '#9c7350';
      g.fillRect(0, 0, W, H);
      const n = 3;
      const cw = W / n;
      const ch = H / 2;
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < n; i++) {
          g.fillStyle = '#7a573a';
          g.fillRect(i * cw + 4, j * ch + 4, cw - 8, ch - 8);
          const col = FRUIT_COLORS[(i + j * n) % FRUIT_COLORS.length];
          for (let k = 0; k < 14; k++) {
            g.fillStyle = col;
            g.beginPath();
            g.arc(i * cw + 14 + rand() * (cw - 28), j * ch + 14 + rand() * (ch - 28), 9 + rand() * 4, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
      break;
    }
    case 'pastry': {
      // 카페 디저트 쇼케이스 (앞면)
      g.fillStyle = '#f6efe6';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#2c3446';
      g.fillRect(8, 8, W - 16, H * 0.62);
      for (let r = 0; r < 2; r++) {
        for (let x = 20; x < W - 30; x += 34) {
          g.fillStyle = ['#f3c6a5', '#e8a87c', '#fff1d6', '#d98c8c'][Math.floor(rand() * 4)];
          roundRect(g, x, 20 + r * H * 0.3 + H * 0.12, 24, H * 0.12, 6);
          g.fill();
        }
      }
      break;
    }
    case 'atm': {
      g.fillStyle = '#d9dee6';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#ff5c00';
      g.fillRect(0, 0, W, H * 0.08);
      g.fillStyle = '#1f2b44';
      g.fillRect(W * 0.15, H * 0.16, W * 0.7, H * 0.26);
      g.fillStyle = '#5fb3ff';
      g.fillRect(W * 0.19, H * 0.2, W * 0.62, H * 0.18);
      g.fillStyle = '#8a93a3';
      for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) g.fillRect(W * (0.3 + i * 0.14), H * (0.5 + j * 0.05), W * 0.1, H * 0.035);
      g.fillStyle = '#2b2f38';
      g.fillRect(W * 0.25, H * 0.75, W * 0.5, H * 0.03);
      g.fillStyle = '#ffffff';
      g.font = `bold ${Math.round(H * 0.05)}px sans-serif`;
      g.textAlign = 'center';
      g.fillText('ATM', W / 2, H * 0.06);
      break;
    }
    case 'vault': {
      g.fillStyle = '#8c939e';
      g.fillRect(0, 0, W, H);
      const cx = W / 2;
      const cy = H / 2;
      const r = Math.min(W, H) * 0.38;
      g.fillStyle = '#b6bcc6';
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#6d737d';
      g.lineWidth = 8;
      g.stroke();
      g.lineWidth = 10;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55);
        g.stroke();
      }
      g.fillStyle = '#4e545e';
      g.beginPath();
      g.arc(cx, cy, r * 0.16, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'drawers': {
      g.fillStyle = '#a3abb6';
      g.fillRect(0, 0, W, H);
      const rows = 4;
      const cols = 2;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x = (i * W) / cols + 6;
          const y = (j * H) / rows + 6;
          g.fillStyle = '#b9c0ca';
          g.fillRect(x, y, W / cols - 12, H / rows - 12);
          g.fillStyle = '#5d646f';
          g.fillRect(x + (W / cols - 12) / 2 - 18, y + 14, 36, 7);
        }
      }
      break;
    }
    case 'stove': {
      g.fillStyle = '#3b414c';
      g.fillRect(0, 0, W, H);
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 4; i++) {
          const cx = (W / 4) * (i + 0.5);
          const cy = (H / 2) * (j + 0.5);
          g.strokeStyle = '#1e2229';
          g.lineWidth = 8;
          g.beginPath();
          g.arc(cx, cy, Math.min(W / 8, H / 4) * 0.7, 0, Math.PI * 2);
          g.stroke();
          g.strokeStyle = '#ff7a3d';
          g.lineWidth = 3;
          g.beginPath();
          g.arc(cx, cy, Math.min(W / 8, H / 4) * 0.35, 0, Math.PI * 2);
          g.stroke();
        }
      }
      break;
    }
  }
}

const cache = new Map<string, Texture>();
const base = new Map<SkinKind, CanvasTexture>();

/** 집기 면 텍스처. repeatX: 면 가로 방향 반복 수 */
export function skinTexture(kind: SkinKind, repeatX = 1, repeatY = 1): Texture {
  const key = `${kind}:${repeatX}:${repeatY}`;
  let t = cache.get(key);
  if (t) return t;
  let b = base.get(kind);
  if (!b) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    draw(kind, canvas.getContext('2d')!, 256, 256);
    b = new CanvasTexture(canvas);
    b.colorSpace = SRGBColorSpace;
    b.anisotropy = 8;
    b.wrapS = b.wrapT = RepeatWrapping;
    base.set(kind, b);
  }
  t = b.clone();
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  cache.set(key, t);
  return t;
}
