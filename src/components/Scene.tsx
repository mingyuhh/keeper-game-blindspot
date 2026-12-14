import { runtime } from '../game/runtime';
import { useGame } from '../game/store';
import { VENUES } from '../game/venues';
import { Arena } from './Arena';
import { Celebration } from './Celebration';
import { CctvCamera } from './CctvCamera';
import { GameController } from './GameController';
import { Guard } from './Guard';
import { KeeperItems } from './KeeperItem';
import { Player } from './Player';

export function Scene() {
  // 매장·난이도가 바뀌면 store 가 runtime 을 다시 만든 뒤 이 값이 바뀌므로, 그에 맞춰 집기·카메라·경비원을 새로 그린다
  const venueId = useGame((s) => s.venue);
  const difficulty = useGame((s) => s.difficulty);
  const stage = `${venueId}-${difficulty}`;
  const celebrate = useGame((s) => s.celebrate); // 탈출 성공 장면: 매장은 숨기고(다시 만들지 않게 그대로 둠) 무대를 그린다
  return (
    <>
      <color attach="background" args={['#141a28']} />
      <fog attach="fog" args={['#141a28', 40, 95]} />
      <hemisphereLight args={['#dfe6ff', '#39405a', 1.1]} />
      <directionalLight
        position={[14, 26, 10]}
        intensity={1.8}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={28}
        shadow-camera-bottom={-28}
        shadow-camera-near={1}
        shadow-camera-far={80}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <GameController />
      <group visible={!celebrate}>
        <group key={stage}>
          <Arena venue={VENUES[venueId]} />
          {runtime.cams.map((c) => (
            <CctvCamera key={c.def.id} cam={c} />
          ))}
          {runtime.guards.map((g) => (
            <Guard key={g.id} guard={g} />
          ))}
          <KeeperItems />
        </group>
        <Player />
      </group>
      {celebrate && <Celebration venue={VENUES[venueId]} />}
    </>
  );
}
