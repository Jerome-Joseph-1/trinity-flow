import { Spinner } from '../ui';

// Shown straight away while the projects page loads, laid out like the page so nothing jumps when it arrives.
export default function Loading() {
  return (
    <div className="page" aria-busy="true">
      <header className="top2"><span className="sk sk-desk" /><span className="top-r"><span className="sk sk-search" /></span></header>
      <main className="home-in">
        <div className="hello"><span className="sk sk-h1" /></div>
        <div className="htpls">{[0, 1, 2, 3].map((i) => <div key={i} className="htpl skel"><span className="pv" /><span className="tx"><span className="sk sk-t" /><span className="sk sk-m" /></span></div>)}</div>
        <div className="loading-row" role="status"><Spinner size={18} />Loading your projects…</div>
      </main>
    </div>
  );
}
