import { useEffect, useRef } from 'react';
import { PATCH_NOTES } from '../game/patchNotes';

/** 메인 화면의 패치노트 창. 최신 버전이 맨 위 */
export function PatchNotes({ onClose }: { onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeBtn.current?.focus();
    // 창이 열려 있는 동안 Enter(게임 시작) 같은 게임 단축키가 먹지 않게 먼저 가로챈다 (버튼 기본 동작은 그대로)
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="overlay overlay-notes" onClick={onClose}>
      <div
        className="card card-notes"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notes-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="notes-head">
          <h2 id="notes-title" className="heading">
            패치노트
          </h2>
          <button ref={closeBtn} className="btn btn-ghost notes-close" onClick={onClose}>
            닫기 <small>Esc</small>
          </button>
        </div>
        <div className="notes-list">
          {PATCH_NOTES.map((n, i) => (
            <section key={n.version} className={`note${i === 0 ? ' is-latest' : ''}`}>
              <h3 className="note-head">
                <span className="note-ver">v{n.version}</span>
                <span className="note-date">{n.date}</span>
                {i === 0 && <span className="note-badge">최신</span>}
              </h3>
              <ul>
                {n.items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
