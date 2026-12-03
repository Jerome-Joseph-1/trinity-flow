'use client';
import { useEffect, useRef } from 'react';
import { Building2, Calendar, Check, FileText, Flag, Hand, Image as ImageIcon, MapPin, MessageSquareText, MousePointer2, Newspaper, StickyNote, User } from 'lucide-react';

// The landing page's picture of a board, drawn in HTML so it stays sharp and shows every kind of card,
// shape, status and line. It is laid out at a fixed 1160×640 and scaled to fit its column.
const W = 1160, H = 640;
const GREY = '#A9A59B', BLUE = '#2E5BD8', GREEN = '#2F8A55', AMBER = '#B7791F', RED = '#CC4436', PURPLE = '#7652D6';
const COLOURS = [GREY, BLUE, GREEN, AMBER, RED, PURPLE];

// path, colour, label, label position, dashed
const EDGES: [string, string, string, number, number, boolean?][] = [
  ['M139 129 C214 129 214 129 288 129', BLUE, 'voted for', 214, 129],
  ['M139 387 C214 387 214 376 288 376', GREY, 'CEO of', 214, 382],
  ['M405 185 C405 264 405 264 405 342', GREY, 'awarded to', 405, 264],
  ['M405 405 C405 441 405 441 405 476', GREY, 'works in', 405, 441],
  ['M600 86 C562 86 562 124 524 124', GREY, 'about', 562, 105],
  ['M920 81 C887 81 887 86 844 86', GREEN, 'supports', 882, 83],
  ['M721 267 C721 305 721 305 721 342', AMBER, 'about', 721, 305],
  ['M520 374 C560 374 560 374 598 374', RED, 'paid $1.2M', 560, 374],
  ['M920 262 C878 262 884 362 844 364', PURPLE, 'about', 882, 312, true],
  ['M920 472 C878 472 884 390 844 390', GREY, 'shows', 882, 432],
  ['M721 468 C721 440 721 440 721 407', GREY, '', 0, 0],
];

const at = (left: number, top: number, width?: number) => ({ left, top, width });

function Card({ x, y, w, icon, title, tint, children }: { x: number; y: number; w: number; icon: React.ReactNode; title: string; tint?: string; children?: React.ReactNode }) {
  return <div className={`hb-card${tint ? ` ${tint}` : ''}`} style={at(x, y, w)}><div className="hb-h">{icon}<b>{title}</b></div>{children}</div>;
}

function Harbor() {
  return (
    <svg width="100%" height="100%" viewBox="0 0 210 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="hb-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#C9D8E6" /><stop offset="1" stopColor="#E9E2D3" /></linearGradient>
        <linearGradient id="hb-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6E8C9C" /><stop offset="1" stopColor="#3F5967" /></linearGradient>
      </defs>
      <rect width="210" height="110" fill="url(#hb-sky)" />
      <path d="M0 58 L28 50 L52 55 L80 46 L110 54 L140 48 L170 55 L210 50 V66 H0Z" fill="#9AA79F" />
      <rect y="64" width="210" height="46" fill="url(#hb-sea)" />
      <path d="M34 64 H176 L166 80 H44Z" fill="#2B2F33" />
      <rect x="58" y="52" width="44" height="12" fill="#C4572F" /><rect x="108" y="56" width="30" height="8" fill="#D8D2C4" />
      <path d="M140 64 L154 22 M154 22 L178 40" stroke="#E0A43A" strokeWidth="2.4" fill="none" /><path d="M178 40 V58" stroke="#3B3934" strokeWidth="1" />
      <path d="M10 88 H60 M90 94 H150 M160 86 H200" stroke="#8EA6B3" strokeWidth="1.2" opacity=".7" />
      <text x="62" y="61" fontFamily="Inter,system-ui,sans-serif" fontSize="6.5" fontWeight="700" fill="#fff">NORTHPIER</text>
    </svg>
  );
}

export function HeroBoard() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => el.style.setProperty('--k', String(el.clientWidth / W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const i = 15;
  return (
    <div ref={box} className="hb" role="img"
      aria-label="An Askedin Flow board about a harbor dredging contract. People, organisations, an event, a source document, a photo and four claims are joined by labelled, colour-coded lines, and each claim is marked Verified, Alleged, Hypothesis or Open question.">
      <div className="hb-in" aria-hidden="true">
        <div className="hb-top">
          <span className="hb-mark"><Newspaper size={14} /></span>
          <span className="hb-crumb">Ortega Desk <i>/</i> <b>Harbor dredging contract</b></span>
          <span className="hb-seg"><span className="on">Board</span><span>Outline</span><span>Images</span></span>
          <span className="hb-r"><span className="hb-saved"><i />Saved</span><span className="hb-share">Share</span><span className="hb-av">MO</span></span>
        </div>
        <div className="hb-canvas">
          <svg className="hb-edges" width={W} height={H - 52} viewBox={`0 0 ${W} ${H - 52}`}>
            <defs>{COLOURS.map((c, n) => (
              <marker key={c} id={`hb-a${n}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M1 1 L8 5 L1 9" fill="none" stroke={c} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
            ))}</defs>
            {EDGES.map(([d, c, , , , dash]) => <path key={d} d={d} fill="none" stroke={c} strokeWidth={c === GREY ? 1.4 : 1.8} strokeDasharray={dash ? '5 4' : undefined} markerEnd={`url(#hb-a${COLOURS.indexOf(c)})`} />)}
          </svg>
          {EDGES.filter((e) => e[2]).map(([, c, t, x, y]) => <span key={t + x} className="hb-el" style={{ left: x, top: y, ...(c !== GREY && { color: c, borderColor: `${c}40` }) }}>{t}</span>)}

          <div className="hb-disc" style={at(54, 100)}><span className="c">DR</span><span className="n">Dana Ruiz</span><span className="r">Councillor, Ward 4</span></div>
          <div className="hb-disc sq" style={at(54, 358)}><span className="c">TA</span><span className="n">Tomas Albescu</span><span className="r">CEO, Kessler</span></div>

          <span className="hb-start" style={at(290, 52)}><Flag size={11} />Start here</span>
          <Card x={290} y={74} w={232} icon={<Calendar size={i} />} title="Council awards the contract">
            <div className="hb-m">14 Mar 2026 · 7–2 vote</div>
            <div className="hb-pin"><span className="done"><Check size={12} />Get the vote record</span><span><i />Ask the clerk for minutes</span></div>
          </Card>
          <Card x={290} y={344} w={230} icon={<Building2 size={i} />} title="Kessler Dredge & Marine" tint="amber"><div className="hb-s">Contractor, Brennan Bay</div></Card>
          <div className="hb-pill" style={at(322, 478)}><MapPin size={14} />Port of Brennan Bay</div>

          <Card x={600} y={44} w={242} icon={<MessageSquareText size={i} />} title="Kessler’s bid was $4.2M above the runner-up"><span className="hb-st ver"><Check size={11} />Verified</span></Card>
          <Card x={600} y={182} w={242} icon={<MessageSquareText size={i} />} title="Councillor Ruiz holds shares in Northpier"><span className="hb-st all">Alleged</span></Card>
          <Card x={600} y={344} w={242} icon={<Building2 size={i} />} title="Northpier Holdings LLC" tint="red"><div className="hb-s">Delaware · formed Aug 2025</div></Card>
          <Card x={600} y={468} w={242} icon={<MessageSquareText size={i} />} title="Who really owns Northpier?"><span className="hb-st q">Open question</span></Card>
          <Card x={920} y={220} w={210} icon={<MessageSquareText size={i} />} title="Northpier is a front for Kessler"><span className="hb-st hyp">Hypothesis</span></Card>
          <Card x={920} y={40} w={210} icon={<FileText size={i} />} title="Bid evaluation memo"><div className="hb-q">“Highest on readiness, not on price.” p. 6</div></Card>
          <div className="hb-card hb-photo" style={at(920, 398, 210)}><div className="hb-img"><Harbor /></div><div className="hb-h"><ImageIcon size={i} /><b>pier7-barge.jpg</b></div></div>

          <div className="hb-dock">
            <span className="on"><MousePointer2 size={17} /></span><span><Hand size={17} /></span><i />
            {[StickyNote, User, Building2, Calendar, MessageSquareText, FileText, ImageIcon].map((I, n) => <span key={n}><I size={17} /></span>)}
          </div>
        </div>
      </div>
    </div>
  );
}
