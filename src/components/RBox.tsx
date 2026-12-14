import { roundBox } from '../three/toy';

/** 메시 안에 넣는 둥근 모서리 상자 모양 (<boxGeometry> 대신). 같은 크기는 공유하므로 메시가 사라져도 버리지 않는다 */
export function RBox({ args, r }: { args: readonly number[]; r?: number }) {
  return <primitive object={roundBox(args[0], args[1], args[2], r)} attach="geometry" dispose={null} />;
}
