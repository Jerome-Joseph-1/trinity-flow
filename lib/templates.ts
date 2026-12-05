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

export const EXAMPLES = [['Dyatlov Pass, 1959: what we know and what we don’t', dyatlov], ['Stuxnet: the worm that sabotaged Natanz', stuxnet]] as const;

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
