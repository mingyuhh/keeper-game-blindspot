import { ITEM_GUIDE, KIND_LABEL } from './guideItems';
import { Modal } from './Modal';

/** 메인 화면의 아이템 도감 창: 아이템마다 아이콘·구분·개수·효과·팁 */
export function ItemGuide({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      id="guide"
      title="아이템 도감"
      sub="매장 곳곳에 떠 있는 아이템은 몸에 닿으면 자동으로 먹습니다"
      className="card-guide"
      onClose={onClose}
    >
      {ITEM_GUIDE.map((it) => (
        <section key={it.id} className={`guide-item kind-${it.kind}`}>
          <div className="guide-icon" aria-hidden="true">
            <it.icon />
          </div>
          <div className="guide-body">
            <h3 className="guide-name">
              {it.name}
              <small>{it.en}</small>
            </h3>
            <div className="guide-chips">
              <span className="guide-chip guide-kind">{KIND_LABEL[it.kind]}</span>
              <span className="guide-chip">{it.count}</span>
              {it.since && <span className="guide-chip guide-since">v{it.since} 추가</span>}
            </div>
            <ul className="guide-effect">
              {it.effect.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            {it.tip && (
              <p className="guide-tip">
                <b>팁</b>
                {it.tip}
              </p>
            )}
          </div>
        </section>
      ))}
    </Modal>
  );
}
