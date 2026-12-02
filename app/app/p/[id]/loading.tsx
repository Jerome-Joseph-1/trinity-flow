import { Spinner } from '../../../ui';

// Shown straight away while a board loads: the same bars as the board screen, with the canvas waiting.
export default function Loading() {
  return (
    <div className="app" aria-busy="true">
      <main className="main">
        <header className="top2"><span className="sk sk-desk" /><span className="top-r"><span className="sk sk-search" /></span></header>
        <div className="viewbar"><span className="sk sk-seg" /></div>
        <section className="content"><div className="board"><div className="loading-board" role="status"><Spinner size={22} />Opening board…</div></div></section>
      </main>
    </div>
  );
}
