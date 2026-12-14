import { useCallback, useState, type MouseEvent } from 'react';
import { VERSION } from '../game/patchNotes';
import { useGame } from '../game/store';
import { DIFFICULTIES, ITEM_COUNT, VENUES, VENUE_ORDER, type Difficulty, type VenueId } from '../game/venues';
import { keeperLogoUrl } from '../three/keeper';
import { DomeIcon } from './DomeIcon';
import { formatTime } from './format';
import { ITEM_GUIDE } from './guideItems';
import { ItemGuide } from './ItemGuide';
import { PatchNotes } from './PatchNotes';

// 버튼 클릭 후 포커스가 남아 있으면 Space(점프)가 버튼을 다시 누르므로 바로 해제
const blurAfter = (fn: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
  e.currentTarget.blur();
  fn();
};

const DIFF_ORDER: Difficulty[] = ['easy', 'normal', 'hard'];

/** 매장·난이도 선택 (메뉴) */
function Setup() {
  const venue = useGame((s) => s.venue);
  const picked = useGame((s) => s.picked);
  const difficulty = useGame((s) => s.difficulty);
  const setVenue = useGame((s) => s.setVenue);
  const setDifficulty = useGame((s) => s.setDifficulty);
  const d = DIFFICULTIES[difficulty];
  return (
    <div className="setup">
      <div className="setup-group">
        <label className="setup-label" htmlFor="venue-select">
          플레이 장소
        </label>
        {/* 처음엔 비어 있어서 사용자가 직접 골라야 시작할 수 있다 */}
        <div className={`select-wrap${picked ? '' : ' is-empty'}`}>
          <select
            id="venue-select"
            className="select"
            value={picked ? venue : ''}
            required
            onChange={(e) => setVenue(e.target.value as VenueId)}
          >
            <option value="" disabled>
              매장을 선택하세요
            </option>
            {VENUE_ORDER.map((id) => (
              <option key={id} value={id}>
                {VENUES[id].name}
              </option>
            ))}
          </select>
        </div>
        <p className="setup-desc">
          {picked ? VENUES[venue].blurb : `${VENUE_ORDER.length}곳 중 플레이할 매장을 고르세요.`}
        </p>
      </div>
      <div className="setup-group">
        <span className="setup-label">난이도</span>
        <div className="seg seg-3" role="radiogroup" aria-label="난이도">
          {DIFF_ORDER.map((id) => (
            <button
              key={id}
              role="radio"
              aria-checked={id === difficulty}
              className={`${id === difficulty ? 'is-on' : ''} diff-${id}`}
              onClick={(e) => {
                e.currentTarget.blur();
                setDifficulty(id);
              }}
            >
              {DIFFICULTIES[id].label}
            </button>
          ))}
        </div>
        <p className="setup-desc">
          {d.desc}
          {difficulty !== 'easy' && ' · 경비원은 10초마다 1명씩 늘고, 18초 뛰면 5초 쉽니다'}
          {difficulty === 'hard' && ' · 빨간 빛의 추적 CCTV는 멈춰 있으면 따라잡힙니다'}
        </p>
      </div>
    </div>
  );
}

function Controls() {
  return (
    <ul className="keys">
      <li>
        <kbd>클릭</kbd> 그 지점까지 이동
      </li>
      <li>
        <kbd>누른 채 끌기</kbd> 커서 따라가기
      </li>
      <li>
        <kbd>Space</kbd> 점프 (상자·낮은 벽)
      </li>
      <li>
        <kbd>WASD</kbd> 화면 기준 이동
      </li>
      <li>
        <kbd>휠</kbd> 줌 · <kbd>Esc</kbd> 일시정지
      </li>
    </ul>
  );
}

export function Overlay() {
  const [notesOpen, setNotesOpen] = useState(false);
  const closeNotes = useCallback(() => setNotesOpen(false), []);
  const [guideOpen, setGuideOpen] = useState(false);
  const closeGuide = useCallback(() => setGuideOpen(false), []);
  const phase = useGame((s) => s.phase);
  const best = useGame((s) => s.best);
  const picked = useGame((s) => s.picked);
  const lastTime = useGame((s) => s.lastTime);
  const lastReason = useGame((s) => s.lastReason);
  const venue = useGame((s) => s.venue);
  const difficulty = useGame((s) => s.difficulty);
  const lastItems = useGame((s) => s.lastItems);
  const newRecord = useGame((s) => s.newRecord);
  const start = useGame((s) => s.start);
  const resume = useGame((s) => s.resume);
  const toMenu = useGame((s) => s.toMenu);

  if (phase === 'playing' || phase === 'escape') return null;

  if (phase === 'menu') {
    return (
      <>
        <div className="overlay">
          <div className="card card-menu">
            <div className="menu-intro">
              <div className="intro-top">
                <div className="secured">
                  <span>Secured by</span>
                  <img src={keeperLogoUrl} alt="keeper" />
                </div>
                <div className="intro-btns">
                  <button className="patch-btn guide-btn" onClick={blurAfter(() => setGuideOpen(true))}>
                    아이템 도감
                  </button>
                  <button className="patch-btn" onClick={blurAfter(() => setNotesOpen(true))}>
                    v{VERSION} · 패치노트
                  </button>
                </div>
              </div>
              <h1 className="title">
                사각지대
                <small>BLIND SPOT</small>
              </h1>
              <p className="lead">
                영업이 끝난 밤, keeper CCTV가 지키는 동네 가게에 들어왔습니다. 주황빛 감시 구역을 피해 진열대·계산대
                뒤 사각지대로 다니며, 매장 곳곳에 떠 있는 keeper CCTV {ITEM_COUNT}대를 모두 모으세요. 다 모으면
                열리는 출구로 빠져나가면 성공, 가장 빨리 탈출한 시간이 기록으로 남습니다.
              </p>
              <div className="legend">
                <span>
                  <i className="sw sw-zone" /> 감시 구역
                </span>
                <span>
                  <i className="sw sw-safe" /> 사각지대
                </span>
                <span>
                  <i className="sw sw-boot" /> 깜빡임 = 곧 가동
                </span>
                <span>
                  <i className="sw sw-track" /> 추적 CCTV
                </span>
                <span>
                  <i className="sw sw-guard" /> 경비원
                </span>
                <span>
                  <i className="sw sw-exit" /> 출구 (다 모으면 열림)
                </span>
                {/* 아이템은 늘어날 수 있어 범례에 하나씩 적지 않고 도감으로 안내한다 */}
                <button className="legend-guide" onClick={blurAfter(() => setGuideOpen(true))}>
                  <span className="legend-guide-icons" aria-hidden="true">
                    {ITEM_GUIDE.slice(0, 4).map((it) => (
                      <it.icon key={it.id} className="sw-item" />
                    ))}
                  </span>
                  아이템 {ITEM_GUIDE.length}종 · 도감에서 보기 ›
                </button>
              </div>
              <Controls />
            </div>
            <div className="menu-side">
              <Setup />
              <div className="goal">
                <span className="setup-label">목표</span>
                <div className="goal-icons" aria-hidden="true">
                  {Array.from({ length: ITEM_COUNT }, (_, i) => (
                    <DomeIcon key={i} />
                  ))}
                </div>
                <p className="goal-text">keeper CCTV {ITEM_COUNT}대를 모두 모은 뒤, 열린 출구로 탈출하면 성공</p>
              </div>
              <div className={`best${picked ? '' : ' is-hint'}`}>
                {!picked
                  ? '매장을 선택하면 시작할 수 있습니다'
                  : best > 0
                    ? `이 매장·난이도 최단 탈출 ${formatTime(best)}`
                    : '아직 탈출 기록이 없습니다'}
              </div>
              <div className="actions">
                <button className="btn btn-primary btn-wide" onClick={blurAfter(start)} disabled={!picked}>
                  시작하기 <small>Enter</small>
                </button>
              </div>
            </div>
          </div>
        </div>
        {notesOpen && <PatchNotes onClose={closeNotes} />}
        {guideOpen && <ItemGuide onClose={closeGuide} />}
      </>
    );
  }

  if (phase === 'paused') {
    return (
      <div className="overlay">
        <div className="card card-small">
          <h2 className="heading">일시정지</h2>
          <Controls />
          <div className="actions">
            <button className="btn btn-primary" onClick={blurAfter(resume)}>
              계속하기 <small>Esc</small>
            </button>
            <button className="btn btn-ghost" onClick={blurAfter(toMenu)}>
              메인으로
            </button>
          </div>
        </div>
      </div>
    );
  }

  const won = lastReason === 'clear';
  if (won) {
    // 탈출 성공: 가운데 성공 장면(주인공)이 보이도록 위엔 성공 자막, 아래엔 기록·버튼만 둔다
    return (
      <div className="overlay overlay-escape">
        <div className="escape-caption">
          <div className="over-where">
            {VENUES[venue].name} · 난이도 {DIFFICULTIES[difficulty].label}
          </div>
          <h2 className="escape-title">탈출 성공!</h2>
          <p className="escape-sub">
            keeper CCTV {ITEM_COUNT}대를 들고 {formatTime(lastTime)} 만에 빠져나왔습니다.
          </p>
          {newRecord && <div className="badge">새 최단 기록</div>}
        </div>
        <div className="escape-panel">
          <div className="stats">
            <div>
              <span>탈출 시간</span>
              <strong>{formatTime(lastTime)}</strong>
            </div>
            <div>
              <span>모은 CCTV</span>
              <strong>
                {lastItems}/{ITEM_COUNT}
              </strong>
            </div>
            <div>
              <span>최단 탈출</span>
              <strong>{best > 0 ? formatTime(best) : '—'}</strong>
            </div>
          </div>
          <div className="actions">
            <button className="btn btn-primary" onClick={blurAfter(start)}>
              다시 하기 <small>Enter</small>
            </button>
            <button className="btn btn-ghost" onClick={blurAfter(toMenu)}>
              메인으로
            </button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="overlay overlay-over">
      <div className="card card-small">
        <div className="over-where">
          {VENUES[venue].name} · 난이도 {DIFFICULTIES[difficulty].label}
        </div>
        <h2 className="heading danger">
          {lastReason === 'guard' ? '경비원에게 붙잡혔습니다!' : 'CCTV에 발각되었습니다!'}
        </h2>
        <p className="over-sub">
          {lastItems >= ITEM_COUNT
            ? '출구가 열려 있었는데 아깝습니다! 다 모은 뒤엔 경비원이 3초마다 출동하니 서둘러 빠져나가세요.'
            : lastReason === 'guard'
              ? '경비원은 점프를 못 하고, 18초 뛰면 5초 쉽니다. 계산대·테이블을 넘어 지치게 만드세요.'
              : 'keeper CCTV 구역에 0.8초 넘게 머물렀습니다. 깜빡이는 새 카메라를 조심하세요.'}
        </p>
        <div className="stats">
          <div>
            <span>경과 시간</span>
            <strong>{formatTime(lastTime)}</strong>
          </div>
          <div>
            <span>모은 CCTV</span>
            <strong>
              {lastItems}/{ITEM_COUNT}
            </strong>
          </div>
          <div>
            <span>최단 탈출</span>
            <strong>{best > 0 ? formatTime(best) : '—'}</strong>
          </div>
        </div>
        <div className="actions">
          <button className="btn btn-primary" onClick={blurAfter(start)}>
            다시 하기 <small>Enter</small>
          </button>
          <button className="btn btn-ghost" onClick={blurAfter(toMenu)}>
            매장·난이도 바꾸기
          </button>
        </div>
      </div>
    </div>
  );
}
