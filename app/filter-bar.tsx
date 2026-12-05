'use client';
import { Popover } from 'radix-ui';
import { useBoard } from '@/lib/store';
import { cardHas, filterCount, HAS_OPTIONS, matches, NO_FILTER, type Filter } from '@/lib/filter';
import { KINDS, STATUSES, type Kind } from '@/lib/types';

const STATUS_DOT: Record<string, string> = { verified: '#21643D', alleged: '#B7791F', hypothesis: '#5639A8', question: '#8C897F' };

/** The Filter button and its dropdown: type, what a card has, claim status and tags, all in one place under the button. */
export function FilterMenu({ filter, setFilter, query, children, dims = true }: { filter: Filter; setFilter: (f: Filter) => void; query: string; children: React.ReactNode; dims?: boolean }) {
  const nodes = useBoard((s) => s.nodes);
  const count = (pick: (n: (typeof nodes)[number]) => boolean) => nodes.filter(pick).length;
  const tags = [...new Set(nodes.flatMap((n) => n.data.tags ?? []))].sort((a, b) => a.localeCompare(b));
  const shown = nodes.filter((n) => matches(n, filter, query)).length;
  const active = filterCount(filter) > 0 || !!query.trim();
  const toggle = (key: 'kinds' | 'statuses' | 'tags' | 'has', v: string) =>
    setFilter({ ...filter, [key]: filter[key].includes(v) ? filter[key].filter((x) => x !== v) : [...filter[key], v] });

  const row = (key: 'kinds' | 'statuses' | 'tags' | 'has', v: string, label: React.ReactNode, n: number) => (
    <label key={v} className="mi fm-row">
      <input type="checkbox" className="cbx" checked={filter[key].includes(v)} onChange={() => toggle(key, v)} />
      {label}<span className="end">{n}</span>
    </label>
  );

  return (
    <Popover.Root>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="menu fmenu" align="end" sideOffset={6} aria-label="Filter">
          <div className="fm-h"><b>Filter</b><span className="muted">{active ? `${shown} of ${nodes.length} cards match` : `${nodes.length} cards`}</span>
            {filterCount(filter) > 0 && <button className="btn sm push" onClick={() => setFilter({ ...NO_FILTER, hide: filter.hide })}>Clear all</button>}</div>
          <div className="m-label">Type</div>
          {(Object.keys(KINDS) as Kind[]).filter((k) => filter.kinds.includes(k) || nodes.some((n) => n.data.kind === k)).map((k) => {
            const Icon = KINDS[k].icon;
            return row('kinds', k, <><Icon size={16} />{KINDS[k].label}</>, count((n) => n.data.kind === k));
          })}
          <div className="m-sep" />
          <div className="m-label">Has</div>
          {(() => {
            const present = HAS_OPTIONS.filter((o) => o.key !== 'f:status').map((o) => ({ ...o, n: count((x) => cardHas(x.data, o.key)) })).filter((o) => o.n || filter.has.includes(o.key));
            return present.length ? present.map((o) => row('has', o.key, <><o.icon size={16} />{o.label}</>, o.n)) : <div className="fm-none">No sections on this board yet</div>;
          })()}
          <div className="m-sep" />
          <div className="m-label">Claim status</div>
          {Object.entries(STATUSES).map(([k, v]) => row('statuses', k, <><span className="fm-dot" style={{ background: STATUS_DOT[k] }} />{v}</>, count((n) => n.data.status === k)))}
          <div className="m-sep" />
          <div className="m-label">Tags</div>
          {tags.length ? tags.map((t) => row('tags', t, t, count((n) => !!n.data.tags?.includes(t)))) : <div className="fm-none">No tags on this board yet</div>}
          {dims && <><div className="m-sep" />
          <label className="mi fm-row">Hide cards that don’t match
            <span className="end"><input type="checkbox" role="switch" className="switch" checked={filter.hide} onChange={() => setFilter({ ...filter, hide: !filter.hide })} /></span>
          </label></>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
