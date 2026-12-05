'use client';
import { useEffect, useRef } from 'react';
import { AlertTriangle, Calendar, Check, CircleHelp, FileText, Flag, Hand, Image as ImageIcon, Lightbulb, Map as MapIcon, MapPin, MessageSquareText, MousePointer2, Newspaper, StickyNote, User } from 'lucide-react';

// The landing page's picture of a board: the Dyatlov Pass example, drawn in HTML so it stays sharp.
// It is laid out at a fixed 1160×640 and scaled to fit its column. Cards use the board's layout:
// a top line with the kind icon and the status or date, then the title at full width.
const W = 1160, H = 640;
const GREY = '#A9A59B', BLUE = '#2E5BD8', GREEN = '#2F8A55', RED = '#CC4436', PURPLE = '#7652D6';
const COLOURS = [GREY, BLUE, GREEN, RED, PURPLE];

// path, colour, label, label position, dashed
const EDGES: [string, string, string, number, number, boolean?][] = [
  ['M148 104 C174 104 174 112 200 112', BLUE, 'led', 174, 108],
  ['M305 174 C305 206 305 206 305 238', GREY, 'then', 305, 206],
  ['M305 352 C305 386 305 386 305 418', GREY, 'on', 305, 386],
  ['M410 296 C450 296 450 282 490 282', GREY, 'that night', 450, 289],
  ['M605 210 C605 222 605 222 605 236', GREY, '', 0, 0],
  ['M605 326 C605 342 605 342 605 358', RED, 'raises', 605, 342],
  ['M720 410 C800 410 790 262 870 262', PURPLE, 'explains?', 795, 336, true],
  ['M720 446 C800 446 790 404 870 404', RED, 'ruled out', 795, 430, true],
  ['M1000 160 C1000 184 1000 184 1000 208', GREEN, 'supports', 1000, 184],
];

const at = (left: number, top: number, width?: number) => ({ left, top, width });

type Tint = 'green' | 'red' | 'purple' | 'amber';
function Card({ x, y, w, icon, top, title, tint, children }: { x: number; y: number; w: number; icon: React.ReactNode; top: React.ReactNode; title: string; tint?: Tint; children?: React.ReactNode }) {
  return (
    <div className={`hb-card${tint ? ` ${tint}` : ''}`} style={at(x, y, w)}>
      <div className="hb-tl"><span className="hb-ico">{icon}</span>{top}</div>
      <b className="hb-t">{title}</b>
      {children}
    </div>
  );
}
const When = ({ t }: { t: string }) => <span className="hb-when">{t}</span>;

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
  const i = 13;
  return (
    <div ref={box} className="hb" role="img"
      aria-label="An Askedin Flow board about the Dyatlov Pass incident of 1959. The group leader, two dated events, the mountain, a photo of the tent and a scientific paper are joined by labelled, colour-coded lines to claims marked Verified, Open question, Hypothesis and Alleged.">
      <div className="hb-in" aria-hidden="true">
        <div className="hb-top">
          <span className="hb-mark"><Newspaper size={14} /></span>
          <span className="hb-crumb">Ortega Desk <i>/</i> <b>Dyatlov Pass, 1959</b></span>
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

          <div className="hb-disc" style={at(36, 72)}><span className="c photo"><img src="/examples/dyatlov/igor-dyatlov.jpg" alt="" /></span><span className="n">Igor Dyatlov</span><span className="r">Group leader, 23</span></div>

          <span className="hb-start" style={at(200, 52)}><Flag size={11} />Start here</span>
          <Card x={200} y={74} w={210} icon={<Calendar size={i} />} top={<When t="Jan 27, 1959" />} title="The trek sets out on skis">
            <div className="hb-s">A grade-three route toward Otorten</div>
          </Card>
          <Card x={200} y={240} w={210} icon={<Calendar size={i} />} top={<When t="Feb 1, 1959" />} title="Tent pitched on the open slope">
            <div className="hb-s">Diaries and photos stop here</div>
          </Card>
          <div className="hb-pill" style={at(214, 420)}><MapPin size={14} />Kholat Syakhl<span className="hb-map"><MapIcon size={12} /></span></div>

          <div className="hb-card hb-photo green" style={at(490, 30, 230)}>
            <div className="hb-img"><img src="/examples/dyatlov/tent.jpg" alt="" /></div>
            <div className="hb-body"><div className="hb-tl"><span className="hb-ico"><ImageIcon size={i} /></span><When t="Feb 26, 1959" /></div><b className="hb-t">The tent as searchers found it</b></div>
          </div>
          <Card x={490} y={238} w={230} tint="green" icon={<MessageSquareText size={i} />} top={<span className="hb-st ver"><Check size={11} />Verified</span>} title="They cut the tent open from inside and fled" />
          <Card x={490} y={360} w={230} tint="red" icon={<MessageSquareText size={i} />} top={<span className="hb-st q"><CircleHelp size={11} />Open question</span>} title={'Why leave a warm tent at −25\u00a0°C?'}>
            <div className="hb-pin"><span className="done"><Check size={12} />No one else nearby</span><span><i />Why walk 1.5 km downhill?</span></div>
          </Card>

          <Card x={870} y={30} w={260} icon={<FileText size={i} />} top={<When t="2021" />} title="Mechanisms of slab avalanche release">
            <div className="hb-s">Gaume &amp; Puzrin, Communications Earth &amp; Environment</div>
          </Card>
          <Card x={870} y={210} w={260} tint="purple" icon={<MessageSquareText size={i} />} top={<span className="hb-st hyp"><Lightbulb size={11} />Hypothesis</span>} title="A small, delayed slab avalanche hit the tent" />
          <Card x={870} y={354} w={260} icon={<MessageSquareText size={i} />} top={<span className="hb-st all"><AlertTriangle size={11} />Alleged</span>} title="Local Mansi hunters attacked them">
            <div className="hb-s">Ruled out by investigators in 1959</div>
          </Card>

          <div className="hb-credit">Photos: Petr Bartolomey, CC BY-SA 2.0 · tent, public domain</div>

          <div className="hb-dock">
            <span className="on"><MousePointer2 size={17} /></span><span><Hand size={17} /></span><i />
            {[StickyNote, User, MapPin, Calendar, MessageSquareText, FileText, ImageIcon].map((I, n) => <span key={n}><I size={17} /></span>)}
          </div>
        </div>
      </div>
    </div>
  );
}
