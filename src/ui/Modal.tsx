import { useEffect, useRef, type ReactNode } from 'react';

/** 메인 화면 위에 뜨는 창(패치노트·아이템 도감 공용). 바깥을 누르거나 Esc 로 닫는다 */
export function Modal({
  id,
  title,
  sub,
  className,
  onClose,
  children,
}: {
  id: string;
  title: string;
  sub?: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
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
        className={`card card-notes${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="notes-head">
          <div>
            <h2 id={`${id}-title`} className="heading">
              {title}
            </h2>
            {sub && <p className="modal-sub">{sub}</p>}
          </div>
          <button ref={closeBtn} className="btn btn-ghost notes-close" onClick={onClose}>
            닫기 <small>Esc</small>
          </button>
        </div>
        <div className="notes-list">{children}</div>
      </div>
    </div>
  );
}
