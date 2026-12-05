import type { Edge } from '@xyflow/react';
import type { CardData, CardNode, Project } from './types';
import { stuxnet } from './example-stuxnet';
import { dyatlov } from './example-dyatlov';
import { migrateNodes } from './card-templates';

const n = (id: string, x: number, y: number, data: CardData): CardNode => ({ id, type: 'card', position: { x, y }, data });
const e = (source: string, target: string, label: string, sourceHandle = 'r', targetHandle = 'l'): Edge =>
  ({ id: `${source}-${target}`, source, target, label, sourceHandle, targetHandle });

export type Template = { id: string; name: string; description: string; build: () => Omit<Project, 'id' | 'name'> };


export const TEMPLATES: Template[] = [
  { id: 'blank', name: 'Blank board', description: 'Start from an empty board.', build: () => ({ nodes: [], edges: [] }) },
  {
    id: 'investigation', name: 'Investigation map', description: 'An event at the centre with people, claims and sources around it.',
    build: () => ({
      nodes: [
        n('event', 400, 200, { kind: 'event', title: 'What happened', summary: 'One-line summary' }),
        n('person', 80, 180, { kind: 'person', title: 'Key person', summary: 'Role', shape: 'circle' }),
        n('org', 400, 380, { kind: 'org', title: 'Organization', summary: 'What they do' }),
        n('claim', 740, 200, { kind: 'claim', title: 'What do we need to prove?', status: 'question' }),
        n('source', 740, 380, { kind: 'source', title: 'First source', summary: 'Publisher · date' }),
      ],
      edges: [e('person', 'event', 'involved in'), e('event', 'org', 'concerns', 'b', 't'), e('claim', 'event', 'about', 'l', 'r'), e('source', 'claim', 'supports', 't', 'b')],
    }),
  },
  {
    id: 'timeline', name: 'Timeline', description: 'Events in order, left to right.',
    build: () => ({
      nodes: [0, 1, 2, 3].map((i) => n(`ev${i}`, 40 + i * 320, 160, { kind: 'event', title: `Event ${i + 1}`, summary: 'What happened' })),
      edges: [0, 1, 2].map((i) => e(`ev${i}`, `ev${i + 1}`, 'occurred before')),
    }),
  },
  {
    id: 'claim-check', name: 'Claim check', description: 'One claim, the sources for and against it.',
    build: () => ({
      nodes: [
        n('claim', 400, 200, { kind: 'claim', title: 'The claim you are checking', status: 'alleged' }),
        n('for', 60, 80, { kind: 'source', title: 'Source that supports it', summary: 'Publisher · date' }),
        n('against', 60, 320, { kind: 'source', title: 'Source that contradicts it', summary: 'Publisher · date' }),
        n('doc', 740, 200, { kind: 'document', title: 'Primary document', excerpt: 'Paste the key passage', reference: 'p. 1' }),
      ],
      edges: [e('for', 'claim', 'supports'), e('against', 'claim', 'contradicts'), e('claim', 'doc', 'checked against')],
    }),
  },
];

const harbor = (): Omit<Project, 'id' | 'name'> => ({
  nodes: [
    n('interview', 180, 40, { kind: 'note', title: 'Interview: ex-procurement officer', summary: 'Waiver drafted before the storm', sections: [{ id: 's1', type: 'text', title: 'Notes', text: 'Spoke on background, 3 Mar. Says the waiver text was circulating a week before the storm.' }], tags: ['interview'] }),
    n('waiver', 500, 40, { kind: 'event', title: 'Emergency waiver signed', summary: 'No re-tender', date: '2026-01-09', tags: ['procurement'] }),
    n('q', 820, 40, { kind: 'claim', title: 'Who authorised the emergency waiver?', status: 'question' }),
    n('ruiz', 60, 216, { kind: 'person', title: 'Dana Ruiz', summary: 'Councillor, Ward 4', shape: 'circle', tags: ['council'] }),
    n('award', 340, 232, { kind: 'event', start: true, title: 'Council awards the contract', summary: '$38.6M, 7–2 vote', date: '2026-03-14', tags: ['council'] }),
    n('verified', 652, 232, { kind: 'claim', title: 'Kessler’s bid was $4.2M above the runner-up', status: 'verified', tags: ['procurement'] }),
    n('memo', 948, 232, { kind: 'document', title: 'Bid evaluation memo', excerpt: 'Highest on readiness', reference: 'p. 6' }),
    n('albescu', 60, 396, { kind: 'person', title: 'Tomas Albescu', summary: 'CEO, Kessler', shape: 'circle' }),
    n('kessler', 340, 400, { kind: 'org', title: 'Kessler Dredge & Marine', summary: 'Contractor, Brennan Bay', tags: ['procurement'] }),
    n('hyp', 700, 400, { kind: 'claim', title: 'Northpier fees flow back to Kessler', status: 'hypothesis', tags: ['ownership'] }),
    n('ledger', 948, 400, { kind: 'source', title: 'Dredging deal draws scrutiny at City Hall', publisher: 'Port Ledger', author: 'J. Whitcombe', published: '2026-02-02', summary: 'Port Ledger' }),
    n('image', 28, 556, { kind: 'image', title: 'pier7-barge.jpg', src: '/sample/barge.svg', summary: 'Hull reads “Northpier Marine”, 22 Apr.' }),
    n('northpier', 620, 556, { kind: 'org', title: 'Northpier Holdings LLC', summary: 'Delaware · formed Aug 2025', tags: ['ownership'] }),
    n('alleged', 948, 556, { kind: 'claim', title: 'Ruiz’s brother-in-law sits on Northpier’s board', status: 'alleged', tags: ['ownership'], sections: [{ id: 's1', type: 'checklist', title: 'Checklist', pinned: true, items: [{ id: 'a', text: 'Pull Delaware annual report', done: true }, { id: 'b', text: 'Match Okafor to marriage record', done: false }, { id: 'c', text: 'Put question to Ruiz’s office', done: false }] }, { id: 's2', type: 'text', title: 'Notes', text: 'Single anonymous source. Needs the 2025 annual report.' }] }),
  ],
  edges: [
    e('interview', 'waiver', 'contradicts'), e('waiver', 'q', 'raises'), e('waiver', 'award', 'occurred before', 'b', 't'),
    e('ruiz', 'award', 'voted for'), e('verified', 'award', 'about', 'l', 'r'), e('verified', 'memo', 'backed by'),
    e('award', 'kessler', 'awarded to', 'b', 't'), e('albescu', 'kessler', 'CEO of'), e('kessler', 'northpier', 'hired'),
    e('image', 'northpier', 'shows'), e('hyp', 'northpier', 'about', 'b', 't'), e('alleged', 'northpier', 'concerns', 'l', 'r'),
    e('alleged', 'ledger', 'reported by', 't', 'b'),
  ],
});

const hospital = (): Omit<Project, 'id' | 'name'> => ({
  nodes: [
    n('audit', 380, 40, { kind: 'document', start: true, title: 'State billing audit 2025', excerpt: '312 duplicate claims flagged', reference: 'p. 41' }),
    n('hospital', 60, 220, { kind: 'org', title: 'St. Brennan General', summary: 'Regional hospital, 480 beds' }),
    n('vendor', 700, 220, { kind: 'org', title: 'ClearPath Billing', summary: 'Outsourced billing since 2022' }),
    n('cfo', 60, 420, { kind: 'person', title: 'Helen Marsh', summary: 'CFO, St. Brennan', shape: 'circle' }),
    n('claim1', 380, 220, { kind: 'claim', title: 'Patients were billed twice for the same scan', status: 'verified' }),
    n('claim2', 380, 400, { kind: 'claim', title: 'ClearPath was paid per claim filed', status: 'alleged' }),
    n('q', 700, 400, { kind: 'claim', title: 'Did the board know before the audit?', status: 'question' }),
    n('patient', 380, 580, { kind: 'note', title: 'Patient interview: R. Diaz', summary: 'Two invoices for one MRI, March 2025' }),
  ],
  edges: [e('audit', 'claim1', 'supports', 'b', 't'), e('hospital', 'claim1', 'billed'), e('claim1', 'vendor', 'processed by'), e('cfo', 'hospital', 'CFO of', 't', 'b'),
    e('claim2', 'vendor', 'concerns'), e('patient', 'claim1', 'supports', 't', 'b'), e('q', 'vendor', 'about', 't', 'b')],
});

const buses = (): Omit<Project, 'id' | 'name'> => ({
  nodes: [
    n('district', 40, 200, { kind: 'org', start: true, title: 'Harlow School District', summary: '62 buses, 4 depots' }),
    ...[['Failed brake check', '2025-09-02'], ['Bus returned to service', '2025-09-05'], ['Brake failure on Route 9', '2025-10-14']].map(([t, d], i) =>
      n(`ev${i}`, 360 + i * 320, 80, { kind: 'event', title: t, date: d })),
    n('log', 360, 320, { kind: 'document', title: 'Depot 2 inspection log', excerpt: 'Signed off without re-test', reference: 'row 118' }),
    n('claim', 680, 320, { kind: 'claim', title: 'Inspections were signed off without re-tests', status: 'hypothesis' }),
    n('source', 1000, 320, { kind: 'source', title: 'Parents raise alarm after Route 9 crash', publisher: 'Harlow Courier', published: '2025-10-16', summary: 'Harlow Courier' }),
  ],
  edges: [e('district', 'ev0', 'operates'), e('ev0', 'ev1', 'occurred before'), e('ev1', 'ev2', 'occurred before'), e('district', 'log', 'kept'),
    e('log', 'claim', 'supports'), e('source', 'claim', 'reported by', 'l', 'r'), e('claim', 'ev2', 'about', 't', 'b')],
});

export const EXAMPLES = [['Dyatlov Pass, 1959: what we know and what we don’t', dyatlov], ['Stuxnet: the worm that sabotaged Natanz', stuxnet], ['Harbor dredging contract', harbor], ['Hospital billing audit', hospital], ['School bus inspections', buses]] as const;

/**
 * Raise an example's version when its content changes enough that desks which already have it should get the new one.
 * Their old copy is kept, renamed, because people may have changed it.
 */
const EXAMPLE_VERSIONS: Record<string, number> = { 'Dyatlov Pass, 1959: what we know and what we don’t': 2 };
const exampleKey = (name: string) => ((EXAMPLE_VERSIONS[name] ?? 1) > 1 ? `${name}@${EXAMPLE_VERSIONS[name]}` : name);
/** What a desk records once it has received the current examples: each name, plus its version when above 1. */
export const seededKeys = () => [...new Set(EXAMPLES.flatMap(([n]) => [n as string, exampleKey(n)]))];
/** Examples this desk received an older version of. */
export const staleExamples = (seeded: string[]) => EXAMPLES.filter(([n]) => seeded.includes(n) && !seeded.includes(exampleKey(n))).map(([n]) => n as string);

export const makeProject = (template: string, name: string, example = false): Project => {
  const built = EXAMPLES.find(([n]) => n === template)?.[1]() ?? TEMPLATES.find((t) => t.id === template)!.build();
  // Templates and examples are written in the old card format; they start in the current one.
  return { id: crypto.randomUUID(), name, updatedAt: Date.now(), ...(example && { example: true }), ...built, nodes: migrateNodes(built.nodes).nodes };
};
