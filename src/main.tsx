import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { isBlockedAt } from './game/nav';
import { camSees, loadVenue, moveTo, runtime, tick } from './game/runtime';
import { useGame } from './game/store';
import { VENUES } from './game/venues';
import './styles.css';

if (import.meta.env.DEV) {
  // 개발 중 콘솔에서 상태를 들여다보기 위한 핸들
  Object.assign(window, { __blindSpot: { runtime, useGame, tick, camSees, loadVenue, isBlockedAt, moveTo, VENUES } });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
