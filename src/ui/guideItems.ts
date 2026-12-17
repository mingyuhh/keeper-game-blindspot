// 아이템 도감에 실리는 아이템 목록. 새 아이템을 만들면 여기에 한 항목만 추가하면 메인 화면 도감에 나온다.
// 개수·시간은 게임 설정값을 그대로 써서, 밸런스를 바꿔도 설명이 따라 바뀐다.
import type { ComponentType } from 'react';
import { GUARD, JAMMER, SHADOW, SPEED } from '../game/config';
import { ITEM_COUNT } from '../game/venues';
import { DomeIcon } from './DomeIcon';
import { JammerIcon, ShadowPotionIcon, SpeedPotionIcon } from './ItemIcons';

/** goal = 모아야 하는 목표, boost = 먹으면 잠깐 도움이 되는 보조 아이템 */
export type GuideKind = 'goal' | 'boost';

export const KIND_LABEL: Record<GuideKind, string> = {
  goal: '모으기 목표',
  boost: '보조 아이템',
};

export interface GuideItem {
  id: string;
  name: string;
  en: string;
  kind: GuideKind;
  count: string; // 맵에 놓이는 개수
  icon: ComponentType<{ className?: string }>;
  effect: string[]; // 효과 (한 줄씩)
  tip?: string;
  since?: string; // 추가된 버전 (처음부터 있던 건 비움)
}

export const ITEM_GUIDE: GuideItem[] = [
  {
    id: 'keeper-cctv',
    name: 'keeper CCTV',
    en: 'KEEPER DOME CAMERA',
    kind: 'goal',
    count: `판마다 ${ITEM_COUNT}대 · 무작위 자리`,
    icon: DomeIcon,
    effect: [
      '몸에 닿으면 자동으로 주워 모읍니다 (점프 중에도)',
      `${ITEM_COUNT}대를 모두 모으면 출구가 열리고, 그때부터 경비원이 ${GUARD.exitSpawnInterval}초마다 출동합니다`,
      '열린 출구로 빠져나가면 탈출 성공',
    ],
    tip: '감시 구역 안에 놓일 때도 있습니다. 카메라가 다른 쪽을 비출 때 재빨리 주우세요.',
  },
  {
    id: 'shadow-potion',
    name: '그림자 물약',
    en: 'SHADOW POTION',
    kind: 'boost',
    count: `판마다 ${SHADOW.count}개 · 무작위 자리`,
    icon: ShadowPotionIcon,
    effect: [
      `먹으면 ${SHADOW.duration}초 동안 어떤 CCTV에도 찍히지 않습니다 (추적 CCTV도 놓침)`,
      '그동안 모든 경비원이 그 자리에 멈추고, 몸에 닿아도 잡히지 않습니다',
      `주인공이 검은 그림자로 변하며, 숨은 채로 또 먹으면 다시 ${SHADOW.duration}초`,
    ],
    tip: '끝나기 직전에 몸이 깜빡이면 곧 풀립니다. 감시가 촘촘한 길목이나 경비원에게 몰렸을 때 쓰면 좋습니다.',
    since: '1.15',
  },
  {
    id: 'speed-potion',
    name: '스피드 물약',
    en: 'SPEED POTION',
    kind: 'boost',
    count: `판마다 ${SPEED.count}개뿐 · 무작위 자리`,
    icon: SpeedPotionIcon,
    effect: [
      `먹으면 ${SPEED.duration}초 동안 이동속도가 ${SPEED.mul}배가 됩니다 (경비원 속도는 그대로)`,
      '효과가 있는 동안 신발이 노랗게 빛나고, 끝나기 직전에 깜빡입니다',
      '그림자 물약과 함께 먹으면 두 효과가 동시에 적용됩니다',
    ],
    tip: '맵에 하나뿐이니, 감시 구역을 빠르게 가로지르거나 경비원을 따돌려야 할 때 쓰세요.',
    since: '1.17',
  },
  {
    id: 'cctv-jammer',
    name: 'CCTV 교란기',
    en: 'CCTV JAMMER',
    kind: 'boost',
    count: `판마다 ${JAMMER.count}개 · 무작위 자리`,
    icon: JammerIcon,
    effect: [
      `먹은 자리에서 반경 ${JAMMER.radius}m 안을 비추는 CCTV가 ${JAMMER.duration}초 동안 꺼집니다 (멀리 달린 카메라라도 이 근처를 비추면 꺼짐)`,
      '꺼진 CCTV는 감시 구역이 사라지고 그 자리에 멈추며, 머리 위에 「신호 없음」 표시가 뜹니다. 추적 CCTV도 주인공을 놓칩니다',
      '반경 밖의 CCTV와 경비원은 그대로 움직입니다',
    ],
    tip: '다시 켜지기 1초 전부터 감시 구역이 깜빡입니다. CCTV가 몰린 길목 근처에서 먹고 바로 지나가세요.',
    since: '1.20',
  },
];
