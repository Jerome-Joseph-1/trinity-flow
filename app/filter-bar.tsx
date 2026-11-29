'use client';
import { DropdownMenu } from 'radix-ui';
import { ChevronDown, EyeOff, X } from 'lucide-react';
import { useBoard } from '@/lib/store';
import { filterCount, matches, NO_FILTER, type Filter } from '@/lib/filter';
import { KINDS, STATUSES } from '@/lib/types';

function Multi({ label, options, value, onChange }: { label: string; options: [string, string][]; value: string[]; onChange: (v: string[]) => void }) {
  const names = options.filter(([k]) => value.includes(k)).map(([, v]) => v);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button className={`btn sm sec fchip${value.length ? ' on' : ''}`}>{label}{names.length > 0 && `: ${names.join(', ')}`}<ChevronDown size={14} /></button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal><DropdownMenu.Content className="menu scroll" align="start" sideOffset={4}>
        {options.length === 0 && <div className="m-label">Nothing to filter by yet</div>}
        {options.map(([k, v]) => (
          <DropdownMenu.CheckboxItem key={k} className="mi" checked={value.includes(k)}
            onSelect={(e) => { e.preventDefault(); onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]); }}>
            <span className={`cb${value.includes(k) ? ' on' : ''}`} />{v}
          </DropdownMenu.CheckboxItem>
        ))}
      </DropdownMenu.Content></DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function FilterBar({ filter, setFilter, query, onClose }: { filter: Filter; setFilter: (f: Filter) => void; query: string; onClose: () => void }) {
  const nodes = useBoard((s) => s.nodes);
  const tags = [...new Set(nodes.flatMap((n) => n.data.tags ?? []))].sort((a, b) => a.localeCompare(b));
  const shown = nodes.filter((n) => matches(n, filter, query)).length;
  const active = filterCount(filter) > 0 || !!query.trim();
  return (
    <div className="filterbar" role="toolbar" aria-label="Filters">
      <Multi label="Type" options={Object.entries(KINDS).map(([k, v]) => [k, v.label])} value={filter.kinds} onChange={(kinds) => setFilter({ ...filter, kinds })} />
      <Multi label="Tag" options={tags.map((t) => [t, t])} value={filter.tags} onChange={(t) => setFilter({ ...filter, tags: t })} />
      <Multi label="Claim status" options={Object.entries(STATUSES)} value={filter.statuses} onChange={(statuses) => setFilter({ ...filter, statuses })} />
      <button className={`btn sm${filter.hide ? ' on' : ''}`} aria-pressed={filter.hide} onClick={() => setFilter({ ...filter, hide: !filter.hide })}><EyeOff size={14} />Hide others</button>
      <span className="push muted">{active ? `${shown} of ${nodes.length} cards match` : `${nodes.length} cards`}</span>
      {filterCount(filter) > 0 && <button className="btn sm" onClick={() => setFilter(NO_FILTER)}>Clear</button>}
      <button className="ib sm" onClick={onClose} aria-label="Close filters"><X size={14} /></button>
    </div>
  );
}
