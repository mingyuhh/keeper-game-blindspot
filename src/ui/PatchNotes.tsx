import { PATCH_NOTES } from '../game/patchNotes';
import { Modal } from './Modal';

/** 메인 화면의 패치노트 창. 최신 버전이 맨 위 */
export function PatchNotes({ onClose }: { onClose: () => void }) {
  return (
    <Modal id="notes" title="패치노트" onClose={onClose}>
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
    </Modal>
  );
}
