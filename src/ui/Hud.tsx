import { SPEED } from '../game/config';
import { pressJump } from '../game/input';
import { useGame, useHud } from '../game/store';
import { DIFFICULTIES, ITEM_COUNT, VENUES } from '../game/venues';
import { DomeIcon } from './DomeIcon';
import { formatTime } from './format';
import { JammerIcon, ShadowPotionIcon, SpeedPotionIcon } from './ItemIcons';

function Toast() {
  const toast = useGame((s) => s.toast);
  if (!toast) return null;
  return (
    <div key={toast.id} className={`toast${toast.caption ? ' is-caption' : ''}`}>
      <strong>{toast.title}</strong>
      {toast.sub && <span>{toast.sub}</span>}
    </div>
  );
}

export function Hud() {
  const phase = useGame((s) => s.phase);
  const time = useHud((s) => s.time);
  const alert = useHud((s) => s.alert);
  const level = useHud((s) => s.level);
  const seen = useHud((s) => s.seen);
  const activeCams = useHud((s) => s.activeCams);
  const guards = useHud((s) => s.guards);
  const resting = useHud((s) => s.resting);
  const nearGuard = useHud((s) => s.nearGuard);
  const trackers = useHud((s) => s.trackers);
  const tracking = useHud((s) => s.tracking);
  const venue = useGame((s) => s.venue);
  const difficulty = useGame((s) => s.difficulty);
  const items = useHud((s) => s.items);
  const nearItem = useHud((s) => s.nearItem);
  const exit = useHud((s) => s.exit);
  const hide = useHud((s) => s.hide);
  const speed = useHud((s) => s.speed);
  const jam = useHud((s) => s.jam);
  const jammedCams = useHud((s) => s.jammedCams);
  const celebrate = useGame((s) => s.celebrate);
  const diff = DIFFICULTIES[difficulty];

  // 메뉴와 탈출 연출(페이드·성공 장면) 중에는 숨긴다
  if (phase === 'menu' || phase === 'escape' || celebrate) return null;

  const vignette = seen ? 0.35 + alert * 0.65 : alert * 0.5;

  return (
    <div className="hud">
      <div className="vignette" style={{ opacity: vignette }} />
      <div className="shadow-veil" style={{ opacity: hide > 0 ? 1 : 0 }} />

      <div className="hud-panel hud-time">
        <span className="hud-label">경과 시간</span>
        <span className="hud-timer">{formatTime(time)}</span>
        <div className="hud-items">
          <div className="hud-items-row" role="img" aria-label={`keeper CCTV ${items}/${ITEM_COUNT}대 모음`}>
            <div className="hud-items-grid">
              {Array.from({ length: ITEM_COUNT }, (_, i) => (
                <DomeIcon key={i} className={i < items ? 'is-got' : undefined} />
              ))}
            </div>
            <strong>
              {items}/{ITEM_COUNT}
            </strong>
          </div>
          {exit ? (
            <span className="hud-label hud-exit">
              출구 {exit.where} {exit.dist.toFixed(0)}m
            </span>
          ) : (
            nearItem && (
              <span className="hud-label">
                가까운 CCTV {nearItem.where} {nearItem.dist.toFixed(0)}m
              </span>
            )
          )}
        </div>
      </div>

      <div className="hud-panel hud-level">
        <span className={`hud-chip diff-${difficulty}`}>
          {VENUES[venue].name} · {diff.label}
        </span>
        <span className="hud-label">레벨</span>
        <strong>{level}</strong>
        <span className="hud-sep" />
        <span className="hud-label">keeper CCTV</span>
        <strong>{activeCams}</strong>
        {diff.trackers && (
          <>
            <span className="hud-label">추적</span>
            <strong>{trackers}</strong>
          </>
        )}
        {diff.guards && (
          <>
            <span className="hud-sep" />
            <span className="hud-label">경비원</span>
            <strong>{guards}</strong>
            {resting > 0 && <span className="hud-rest">휴식 {resting}</span>}
          </>
        )}
      </div>

      <div className="hud-warns">
        {hide > 0 && (
          <div className="warn-pill warn-shadow">
            <ShadowPotionIcon className="pill-icon" />
            그림자 {hide.toFixed(1)}초 · CCTV·경비원이 못 봅니다
          </div>
        )}
        {speed > 0 && (
          <div className="warn-pill warn-speed">
            <SpeedPotionIcon className="pill-icon" />
            스피드 {speed.toFixed(1)}초 · 이동속도 {SPEED.mul}배
          </div>
        )}
        {jam > 0 && (
          <div className="warn-pill warn-jam">
            <JammerIcon className="pill-icon" />
            교란 {jam.toFixed(1)}초 · CCTV {jammedCams}대 꺼짐
          </div>
        )}
        {tracking && <div className="warn-pill warn-track">추적 CCTV가 따라오는 중 · 멈추지 마세요</div>}
        {nearGuard && (
          <div className={`warn-pill${nearGuard.dist < 4 ? ' is-close' : ''}`}>
            경비원 {nearGuard.where} {nearGuard.dist.toFixed(0)}m
          </div>
        )}
      </div>

      <div className={`hud-alert${hide > 0 ? ' is-shadow' : seen ? ' is-seen' : ''}`}>
        <div className="hud-alert-head">
          <span>{hide > 0 ? '그림자 상태 · 감지되지 않음' : seen ? '감지 중! 사각지대로 피하세요' : '감지도'}</span>
          <span className="num">{Math.round(alert * 100)}%</span>
        </div>
        <div className="hud-bar">
          <div className="hud-bar-fill" style={{ transform: `scaleX(${alert})` }} />
        </div>
      </div>

      <div className="hud-help">
        <kbd>클릭</kbd> 이동 <kbd>끌기</kbd> 따라가기 <kbd>Space</kbd> 점프 <kbd>Esc</kbd> 일시정지
      </div>

      {/* 터치 화면용 점프 (키보드가 없을 때) */}
      {phase === 'playing' && (
        <button
          className="jump-btn"
          aria-label="점프"
          onPointerDown={(e) => {
            e.preventDefault();
            pressJump();
          }}
        >
          점프
        </button>
      )}

      <Toast />
    </div>
  );
}
