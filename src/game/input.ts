// 키보드·포인터(마우스·터치) 입력 상태
const pressed = new Set<string>();
let jumpQueued = false;

/** 화면 포인터. x·y 는 -1..1 정규화 좌표(위 +). steering = 누른 채 끌어서 커서를 곧장 따라가는 중 */
export const pointer = { x: 0, y: 0, held: false, steering: false };
let clickQueued: { x: number; y: number } | null = null;
const BLOCK_DEFAULT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export const isDown = (code: string) => pressed.has(code);

/** 이번 프레임에 점프 키가 새로 눌렸는지 (읽으면 초기화) */
export function consumeJump() {
  const j = jumpQueued;
  jumpQueued = false;
  return j;
}

/** 터치 화면의 점프 버튼 */
export function pressJump() {
  jumpQueued = true;
}

/** 클릭한 화면 위치 (그 지점까지 길찾기 이동). 읽으면 초기화 */
export function queueClick(x: number, y: number) {
  clickQueued = { x, y };
}
export function consumeClick() {
  const c = clickQueued;
  clickQueued = null;
  return c;
}

export function clearInput() {
  pressed.clear();
  jumpQueued = false;
  clickQueued = null;
  pointer.held = false;
  pointer.steering = false;
}

export function bindKeyboard(onKey: (e: KeyboardEvent) => void) {
  const down = (e: KeyboardEvent) => {
    if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
    if (e.code === 'Space' && !e.repeat) jumpQueued = true;
    pressed.add(e.code);
    onKey(e);
  };
  const up = (e: KeyboardEvent) => {
    pressed.delete(e.code);
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', clearInput);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', clearInput);
  };
}
