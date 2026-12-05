import { Building2, Calendar, Check, FileText, Image as ImageIcon, Images, Map as MapIcon, MapPin, MessageSquareText, Search, Plus, User } from 'lucide-react';

// The feature rows on the landing page. Each picture is plain HTML, so it stays sharp and follows dark mode.

const Card = ({ icon, title, sub, tint }: { icon: React.ReactNode; title: string; sub?: string; tint?: string }) => (
  <div className={`lf-card${tint ? ` ${tint}` : ''}`}><div className="t">{icon}<b>{title}</b></div>{sub && <div className="s">{sub}</div>}</div>
);

function Row({ title, text, ticks, flip, children }: { title: string; text: string; ticks?: string[]; flip?: boolean; children: React.ReactNode }) {
  return (
    <div className={`lf-row${flip ? ' flip' : ''}`}>
      <div className="lf-txt">
        <h3>{title}</h3>
        <p>{text}</p>
        {ticks && <ul>{ticks.map((t) => <li key={t}><Check size={16} strokeWidth={2.4} />{t}</li>)}</ul>}
      </div>
      <div className="lf-vis" aria-hidden="true">{children}</div>
    </div>
  );
}

export function Features() {
  const i = 15;
  return (
    <>
      <Row title="A card for every kind of fact"
        text="People, organisations, places, events, claims, documents, links and images each have their own card, with the fields that kind of fact needs: dates, quotes, page numbers, where a source came from."
        ticks={['Drop or paste images straight onto the board', 'Colour and shape cards to group them']}>
        <div className="lf-kinds">
          <Card icon={<User size={i} />} title="Dana Ruiz" sub="Person · Councillor" tint="blue" />
          <Card icon={<Building2 size={i} />} title="Northpier Holdings" sub="Organization" tint="red" />
          <Card icon={<Calendar size={i} />} title="Council vote" sub="Event · 14 Mar 2026" />
          <Card icon={<MessageSquareText size={i} />} title="Bid was $4.2M higher" sub="Claim · Verified" />
          <Card icon={<FileText size={i} />} title="Bid evaluation memo" sub="Document · p. 6" />
          <Card icon={<MapPin size={i} />} title="Port of Brennan Bay" sub="Place" tint="green" />
        </div>
      </Row>

      <Row flip title="Say how things connect"
        text="Draw a line from one card to another and name it: “supports”, “met with”, “paid”. Lines can point one way or both, and a dashed line marks a link you haven’t confirmed.">
        <div className="lf-links">
          {[['Audit report', 'supports', 'Patients billed twice', '', 'one'], ['Helen Marsh', 'met with', 'Billing manager', 'blue', 'both'], ['ClearPath Billing', 'owned by?', 'St. Brennan General', 'purple', 'dash']].map(([a, l, b, c, kind]) => (
            <div key={a} className={`lf-link ${c} ${kind}`}><span className="lf-card"><b>{a}</b></span><span className="lf-line"><i>{l}</i></span><span className="lf-card"><b>{b}</b></span></div>
          ))}
        </div>
      </Row>

      <Row title="Know what’s proven"
        text="Every claim is marked Verified, Alleged, Hypothesis or Open question. Filter the board by status to see what still needs a second source before you publish.">
        <div className="lf-claims">
          <Card icon={<MessageSquareText size={i} />} title="Patients were billed twice for the same scan" /><span className="lf-st ver"><Check size={12} strokeWidth={2.6} />Verified · 2 sources</span>
          <Card icon={<MessageSquareText size={i} />} title="ClearPath was paid per claim filed" /><span className="lf-st all">Alleged · 1 source</span>
          <Card icon={<MessageSquareText size={i} />} title="Did the board know before the audit?" /><span className="lf-st q">Open question</span>
        </div>
      </Row>

      <Row flip title="Photos and places that tell the story"
        text="Give a person their photo and frame it to fit any shape: drag to move it, zoom in on a face. Keep several pictures on one card and choose which one shows, or keep them out of the way until someone opens it. Places can carry a map link that opens in one click."
        ticks={['Crop, pan and zoom a picture to fit circles, squares and cards', 'Pin a Google Maps link to any place']}>
        <div className="lf-media">
          <div className="lf-person"><span className="d"><img src="/examples/dyatlov/igor-dyatlov.jpg" alt="" /></span><b>Igor Dyatlov</b><span>Group leader, 23</span></div>
          <div className="lf-photo"><div className="p"><img src="/examples/dyatlov/tent.jpg" alt="" /><span className="n"><Images size={12} />3</span></div><div className="t"><ImageIcon size={15} /><b>The tent as searchers found it</b></div></div>
          <div className="lf-places">
            <span className="lf-pill"><MapPin size={15} />Kholat Syakhl<span className="m"><MapIcon size={13} /></span></span>
            <span className="lf-pill"><MapPin size={15} />Otorten<span className="m"><MapIcon size={13} /></span></span>
          </div>
          <p className="lf-credit">Photo of Igor Dyatlov: Petr Bartolomey, 1958, CC BY-SA 2.0</p>
        </div>
      </Row>

      <Row title="Find anything in a keystroke"
        text="Press ⌘K to jump to any card, board or action. Every card type has a one-letter shortcut, shown right where you need it.">
        <div className="lf-pal">
          <div className="lf-pin"><Search size={18} />northpier<kbd className="kbd">esc</kbd></div>
          <div className="lf-pl">Cards on this board</div>
          <div className="lf-pi hi"><Building2 size={16} />Northpier Holdings LLC<span>Organization</span></div>
          <div className="lf-pi"><MessageSquareText size={16} />Northpier is a front for Kessler<span>Claim</span></div>
          <div className="lf-pl">Actions</div>
          <div className="lf-pi"><Plus size={16} />New claim<kbd className="kbd">C</kbd></div>
        </div>
      </Row>
    </>
  );
}
