// 게임 밸런스·월드 상수. 매장 배치는 venues.ts, 난이도 조정은 대부분 이 파일에서 한다.

export const WALL_HEIGHT = 1.2; // 매장 외벽 (안이 잘 보이도록 낮게 자른 단면)
export const WALL_THICKNESS = 0.6;

export const PLAYER = {
  radius: 0.4,
  height: 1.7,
  speed: 6.5, // 이동 속도
  faceTurn: 14, // 몸이 가는 방향으로 돌아서는 빠르기 (화면은 돌지 않음)
  groundAccel: 48,
  airAccel: 22,
  jumpVelocity: 7.8, // 최고 높이 ≈ 1.27 (계산대·테이블·냉동고를 넘을 수 있음)
  gravity: 24,
};

// 클릭 이동: 클릭 = 길을 찾아 그 지점까지, 누른 채 끌기 = 커서 쪽으로 곧장
export const MOVE = {
  arrive: 0.12, // 목표 지점에 이만큼 가까워지면 도착
  brake: 1.1, // 마지막 이 거리부터 감속해 목표를 지나치지 않게
  holdDelay: 0.2, // 이 시간(초) 넘게 누르고 있거나
  dragPixels: 14, // 이만큼 끌면 '커서 따라가기'로 바뀜
  steerStop: 0.4, // 커서 따라가기 중 커서가 이보다 가까우면 멈춤
};

// 고정 쿼터뷰 카메라: 항상 북쪽(화면 위)을 보며 주인공을 따라 평행 이동만 한다 (회전하지 않아 멀미가 적음)
export const CAMERA = {
  pitch: 0.98, // 내려다보는 각도 (약 56°). 진열대(2m)에 주인공이 가려지는 폭을 줄이려고 가파르게
  dist: 17,
  minDist: 10, // 휠 줌 범위
  maxDist: 28,
};

// 감지도: 감시 구역 안에 있으면 차오르고, 1이 되면 게임 오버
export const ALERT = {
  fillPerSec: 1 / 0.8, // 카메라 1대 기준 0.8초면 발각
  extraCamFactor: 0.4, // 카메라가 겹칠 때 1대당 추가 배율
  drainPerSec: 0.45,
  drainDelay: 0.6, // 구역을 벗어난 뒤 감소가 시작되기까지의 지연
};

export const LEVEL_DURATION = 12; // 초마다 레벨업
export const BOOT_DURATION = 2.0; // 새 CCTV가 깜빡이며 켜지는 시간 (이 동안은 감지하지 않음)
export const SPEED_PER_LEVEL = 0.07;
export const MAX_SPEED_MUL = 2.0;

// 추적 CCTV(상 난이도): 바닥의 조준점이 주인공을 따라온다. 주인공(6.5)보다 느려서 계속 움직이면 따돌릴 수 있다.
export const TRACKER = {
  aimSpeed: 2.6, // 조준점 이동 속도 (m/s, 레벨 속도 배율이 곱해짐 → 최대 5.2)
  reaction: 0.45, // 주인공을 처음 발견한 뒤 따라오기 시작할 때까지
  idleSpeed: 0.35, // 주인공이 닿지 않는 곳에 있을 때 좌우 훑는 속도
};

// 경비원(중·상 난이도): 점프를 못 하므로 계산대·테이블을 넘어 따돌릴 수 있다
export const GUARD = {
  spawnInterval: 10, // 10초마다 한 명씩 늘어남 (매장별 최대 인원은 venues.ts 의 maxGuards)
  exitSpawnInterval: 3, // 출구가 열린 뒤엔 3초마다
  runDuration: 18, // 18초 뛰면 지쳐서
  restDuration: 5, // 5초 쉰다 (쉬는 동안은 쫓지도, 잡지도 못함)
  speechMin: 3, // 추격 중 말풍선 간격 (초, 3~5초 사이 무작위)
  speechMax: 5,
  speechShow: 2.2, // 말풍선이 떠 있는 시간
  radius: 0.4,
  baseSpeed: 3.9,
  speedPerLevel: 0.2,
  maxSpeed: 5.4,
  alertBoost: 1.18, // CCTV가 주인공을 포착한 직후엔 더 빨리 달려옴 (최대 ≈ 6.4 < 주인공 6.5)
  alertMemory: 1.5, // 포착이 끝난 뒤에도 이 시간 동안 흥분 상태 유지
  catchDistance: 0.9,
  warnDuration: 2.0, // 출동 예고 시간
  repathInterval: 0.35,
};

// 셰이더 uniform 배열 크기
export const MAX_CAMS = 20;
// CCTV 감시 구역 크기 배율: 시야 원뿔 반각과 거리를 같은 비율로 바꾼다.
// v1.10: 1.034 (바닥을 비추는 면적 합계 +10%)
// v1.19: 0.996 = v1.18 보다 면적 합계 -10.1% (매장별 -9.5~-10.7%, 실제 판정식으로 측정). 처음(1.0)보다 살짝 작음
// v1.20: 1.013 (= 0.996 × 1.017) = v1.19 보다 면적 합계 +4.9% (매장별 +4.4~+5.4%)
export const CAM_ZONE_SCALE = 1.013;
export const MAX_BOXES = 24;

// sRGB 0..1 값. 색공간 변환 이후에 섞으므로 그대로 화면 색이 된다.
export const ZONE_COLOR: [number, number, number] = [1.0, 0.72, 0.5]; // 파스텔 주황
export const ZONE_HOT_COLOR: [number, number, number] = [1.0, 0.42, 0.42]; // 주인공을 포착한 카메라
export const ZONE_OPACITY = 0.46;
export const TRACK_COLOR: [number, number, number] = [1.0, 0.6, 0.66]; // 추적 CCTV: 파스텔 빨강
export const TRACK_HOT_COLOR: [number, number, number] = [1.0, 0.3, 0.36];

export const KEEPER_ORANGE = '#ff5c00'; // keeper 로고 배경색

// 출구 문: 매장마다 북쪽 벽(출발점 반대편)에 하나. keeper CCTV 를 모두 모으면 열리고, 들어서면 탈출(승리)
export const EXIT = {
  width: 2.4, // 벽에 뚫린 문 폭
  height: 2.3, // 문짝 높이
  reach: 1.0, // 열린 문 앞, 벽에서 이 거리 안으로 들어서면 탈출
  openTime: 0.8, // 문이 활짝 열리기까지
  fadeOut: 0.25, // 탈출: 게임 화면이 어두워지는 시간
  fadeIn: 0.25, // 이어서 성공 장면이 밝아지는 시간
  celebrate: 3, // 성공 장면(주인공) 재생 시간. 페이드 인과 함께 시작하고, 끝나면 결과 화면
};

// 그림자 물약: 닿으면 잠깐 그림자가 되어 CCTV에 전혀 찍히지 않고, 그동안 모든 경비원이 그 자리에 멈춘다
export const SHADOW = {
  count: 2, // 판마다 무작위 자리에 놓는 개수 (뜨는 높이·획득 거리는 keeper CCTV 와 같음)
  duration: 3, // 숨김 시간 (초). 숨은 채로 또 먹으면 다시 3초
  blink: 0.75, // 끝나기 전 이 시간 동안 깜빡여 곧 풀린다는 걸 알린다
  color: '#a78bfa', // 물약·빛기둥·HUD 의 보라색
};

// 스피드 물약: 닿으면 잠깐 이동속도가 빨라진다 (필드에 하나뿐)
export const SPEED = {
  count: 1, // 판마다 무작위 자리에 놓는 개수
  duration: 3, // 효과 시간 (초). 효과 중에 또 먹을 일은 없지만, 먹으면 다시 3초
  mul: 1.5, // 이동속도 배수 (경비원 속도는 그대로). v1.19: 2 → 1.5
  color: '#ffe04a', // 물약·빛기둥·HUD 의 노란색
};

// CCTV 교란기: 닿으면 주변 바닥을 비추는 CCTV 가 잠깐 꺼진다 (멀리 있는 카메라라도 이 근처를 비추면 꺼짐)
export const JAMMER = {
  count: 2, // 판마다 무작위 자리에 놓는 개수
  duration: 5, // 꺼져 있는 시간 (초). 꺼진 동안 카메라는 멈춰 있고 추적 CCTV 도 주인공을 놓친다
  radius: 6, // 먹은 자리에서 이 반경 안 바닥을 (움직이는 동안 한 번이라도) 비추는 CCTV 를 끈다
  blink: 1, // 다시 켜지기 전 이 시간 동안 감시 구역이 깜빡여 알린다
  color: '#4cc9ff', // 교란기·빛기둥·HUD 의 하늘색
};

// keeper CCTV 아이템 (모두 모으면 출구가 열림)
export const ITEM = {
  height: 1.05, // 떠 있는 높이 (중심)
  pickupRadius: 1.0, // 주인공 중심과 이 거리 안이면 자동 획득
  // 판마다 무작위 배치: 출발점·경비원 출동 지점에서 이만큼 떨어진 빈 바닥에만 놓는다
  spawnGap: 6,
  guardGap: 3,
};

// v3: 목표가 '모으기'에서 '모은 뒤 출구로 탈출'로 바뀌어 이전 기록과는 따로 센다 (v2: 클릭 이동 조작)
export const CLEAR_KEY = 'blindspot.clear.v3'; // + `.${매장}.${난이도}` (가장 짧은 탈출 시간)
export const PREFS_KEY = 'blindspot.prefs.v1';
