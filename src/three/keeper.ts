// keeper 로고 텍스처. PNG를 data URI로 번들에 넣어 별도 파일·CORS 문제 없이 쓴다.
import { MeshBasicMaterial, SRGBColorSpace, TextureLoader } from 'three';
import logoUrl from '../assets/keeper-logo.png?inline';

export { logoUrl as keeperLogoUrl };

const loader = new TextureLoader();

function load(crop: boolean) {
  const tex = loader.load(logoUrl);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  if (crop) {
    // 1200x630 원본에서 워드마크(288..910, 228..400 px) 주변만 잘라 쓴다 → 가로:세로 ≈ 3.1:1
    tex.repeat.set(0.57, 0.35);
    tex.offset.set(0.214, 0.326);
  }
  return tex;
}

/** 워드마크만 잘라낸 라벨 (가로:세로 ≈ 3.1:1) — 카메라·드론·경비원 조끼용 */
export const KEEPER_LABEL_ASPECT = 3.1;
export const keeperLabelMat = new MeshBasicMaterial({ map: load(true), toneMapped: false });

/** 원본 비율 그대로 (1200:630 ≈ 1.9:1) — 벽 배너용 */
export const KEEPER_BANNER_ASPECT = 1200 / 630;
export const keeperBannerMat = new MeshBasicMaterial({ map: load(false), toneMapped: false });
