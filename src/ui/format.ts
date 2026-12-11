/** 초 → "mm:ss.t" */
export function formatTime(t: number) {
  const tenths = Math.floor(t * 10);
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths % 10}`;
}
