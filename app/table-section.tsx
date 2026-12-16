'use client';
import { useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import Papa from 'papaparse';
import { DataGrid, textEditor, type Column } from 'react-data-grid';
import 'react-data-grid/lib/styles.css';
import { BetweenHorizontalEnd, BetweenVerticalEnd, ChevronRight, Download, FileUp, Maximize2, Plus, Search, Table, Trash2, X } from 'lucide-react';
import type { Section } from '@/lib/types';

/** The table lives in the board itself, so keep files small. */
const MAX_BYTES = 512 * 1024;
type Props = { s: Section; set: (p: Partial<Section>) => void; cardTitle: string; readOnly?: boolean };

/** Pads rows to one width; the first row is the header. */
const square = (rows: string[][]) => { const w = Math.max(1, ...rows.map((r) => r.length)); return rows.map((r) => Array.from({ length: w }, (_, i) => r[i] ?? '')); };

function useCsvPicker(set: Props['set']) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const load = (file?: File) => {
    if (!file) return;
    if (file.size > MAX_BYTES) return setError(`That file is ${Math.ceil(file.size / 1024)} KB. Tables take CSV files up to ${MAX_BYTES / 1024} KB.`);
    Papa.parse<string[]>(file, {
      skipEmptyLines: true,
      complete: ({ data }) => { setError(''); set({ rows: square(data.length ? data : [['']]), file: file.name }); },
      error: () => setError('Couldn’t read that file.'),
    });
  };
  const el = <input ref={input} type="file" accept=".csv,.tsv,text/csv" hidden onChange={(e) => { load(e.target.files?.[0]); e.target.value = ''; }} />;
  return { el, error, load, pick: () => input.current?.click() };
}

/** In the card panel: attach a CSV, or a short preview that opens the full table. */
export function TableSection({ s, set, cardTitle, readOnly }: Props) {
  const [open, setOpen] = useState(false);
  const csv = useCsvPicker(set);
  const rows = s.rows ?? [];
  if (!rows.length) return (
    <div className="tbl-empty" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); csv.load(e.dataTransfer.files[0]); }}>
      {csv.el}
      {readOnly ? <span className="muted">Empty</span> : <>
        <button className="btn sm" onClick={csv.pick}><FileUp size={14} />Attach CSV</button>
        <button className="btn sm" onClick={() => set({ rows: [['Column 1', 'Column 2'], ['', '']] })}><Plus size={14} />Blank table</button>
        <span className="hint">or drop a .csv file here</span>
      </>}
      {csv.error && <p className="loc-err">{csv.error}</p>}
    </div>
  );
  const [head, ...body] = rows;
  return (
    <>
      <div className="tblp">
        <table><thead><tr>{head.slice(0, 6).map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
          <tbody>{body.slice(0, 5).map((r, i) => <tr key={i}>{r.slice(0, 6).map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>
        <div className="docp-f"><span>{body.length} row{body.length === 1 ? '' : 's'} × {head.length} column{head.length === 1 ? '' : 's'}{s.file ? ` · ${s.file}` : ''}</span><Maximize2 size={14} className="push" /></div>
        <a href="#table" className="docp-open" aria-label={`Open ${s.title}`} onClick={(e) => { e.preventDefault(); setOpen(true); }} />
      </div>
      {open && <TableDialog s={s} set={set} cardTitle={cardTitle} readOnly={readOnly} onClose={() => setOpen(false)} />}
    </>
  );
}

type Row = { i: number } & Record<string, string | number>;

function TableDialog({ s, set, cardTitle, readOnly, onClose }: Props & { onClose: () => void }) {
  const csv = useCsvPicker(set);
  const [head, ...body] = s.rows ?? [['']];
  const [query, setQuery] = useState('');
  const save = (h: string[], b: string[][]) => set({ rows: [h, ...b] });
  // Size each column to its longest text across the whole table, so widths stay put while searching.
  const fit = (c: number) => Math.min(480, 48 + 7.5 * Math.max(head[c].length, ...body.slice(0, 500).map((r) => r[c].length)));
  const columns: Column<Row>[] = [
    ...(readOnly ? [] : [{
      key: '_del', name: '', width: 36, frozen: true, resizable: false,
      renderCell: ({ row }: { row: Row }) => <button className="ib sm" aria-label={`Delete row ${row.i + 1}`} title="Delete row" onClick={() => save(head, body.filter((_, i) => i !== row.i))}><Trash2 size={13} /></button>,
    }]),
    ...head.map((name, c): Column<Row> => ({
      key: String(c), name, resizable: true, width: fit(c), minWidth: 60, maxWidth: 480,
      ...(!readOnly && { renderEditCell: textEditor }),
      renderHeaderCell: () => readOnly ? name : (
        <div className="tbl-hc">
          <input className="bare" value={name} placeholder={`Column ${c + 1}`} aria-label={`Column ${c + 1} name`} onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => save(head.map((h, j) => (j === c ? e.target.value : h)), body)} />
          {head.length > 1 && <button className="ib sm" aria-label={`Delete column ${name || c + 1}`} title="Delete column" onClick={() => save(head.filter((_, j) => j !== c), body.map((r) => r.filter((_, j) => j !== c)))}><X size={12} /></button>}
        </div>
      ),
    })),
  ];
  // The grid edits a row object keyed by column index; map it back onto the row's cells.
  const q = query.trim().toLowerCase();
  const rows: Row[] = body.map((cells, i) => ({ i, ...Object.fromEntries(cells.map((v, c) => [String(c), v])) }))
    .filter((_, i) => !q || body[i].some((v) => v.toLowerCase().includes(q)));
  // Edits come back for the rows shown; put each one back in its place in the whole table.
  const onRowsChange = (next: Row[]) => {
    const edited = new Map(next.map((r) => [r.i as number, head.map((_, c) => String(r[String(c)] ?? ''))]));
    save(head, body.map((cells, i) => edited.get(i) ?? cells));
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([Papa.unparse([head, ...body])], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: s.file || `${s.title || 'table'}.csv` }).click();
    URL.revokeObjectURL(url);
  };
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="tbl-dlg" aria-describedby={undefined}>
          <div className="note-h tbl-h">
            <Dialog.Title className="crumb"><Table size={16} /><b className="ell">{cardTitle || 'Untitled card'}</b><ChevronRight size={16} /><span>{s.title}</span></Dialog.Title>
            <label className="tbl-search"><Search size={14} />
              <input className="bare" type="search" value={query} placeholder="Search" aria-label="Search the table" onChange={(e) => setQuery(e.target.value)} />
              {q && <span className="muted">{rows.length}/{body.length}</span>}</label>
            {csv.el}
            {!readOnly && <>
              <button className="btn sm" aria-label="Add row" onClick={() => save(head, [...body, head.map(() => '')])}><BetweenHorizontalEnd size={14} /><span>Row</span></button>
              <button className="btn sm" aria-label="Add column" onClick={() => save([...head, `Column ${head.length + 1}`], body.map((r) => [...r, '']))}><BetweenVerticalEnd size={14} /><span>Column</span></button>
              <button className="btn sm" aria-label="Replace CSV" onClick={csv.pick}><FileUp size={14} /><span className="wide">Replace CSV</span></button>
            </>}
            <button className="ib" aria-label="Download CSV" title="Download CSV" onClick={download}><Download size={18} /></button>
            <Dialog.Close asChild><button className="ib" aria-label="Close" title="Close  Esc"><X size={18} /></button></Dialog.Close>
          </div>
          {csv.error && <p className="loc-err tbl-err">{csv.error}</p>}
          <DataGrid className="tbl-grid" columns={columns} rows={rows} rowKeyGetter={(r) => r.i as number} onRowsChange={onRowsChange} />
          {q && !rows.length && <p className="muted tbl-none">No rows match “{query}”.</p>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
