/** How each example project is presented on the landing and home pages. `name` matches EXAMPLES in templates.ts.
 *  The landing page shows the ones with `landing: true`, four to a row. */
export const EXAMPLE_META = [
  { slug: 'dyatlov', name: 'Dyatlov Pass, 1959: what we know and what we don’t', tag: 'Weigh the theories', dot: '#7652D6', ink: '#5B3BB8', h: 750, landing: true, text: 'Nine hikers, one night, decades of theories: 30 sourced cards separating what’s verified from what’s guessed.' },
  { slug: 'harbor', name: 'Harbor dredging contract', tag: 'Follow the money', dot: '#F2A93B', ink: '#9A5B07', h: 750, landing: true, text: 'Who signed off on a $38.6M contract, and who ended up being paid.' },
  { slug: 'hospital', name: 'Hospital billing audit', tag: 'Check a claim', dot: '#22B3A1', ink: '#0E7A6D', h: 750, landing: true, text: 'One claim about double billing, tested against an audit, a billing firm and a patient.' },
  { slug: 'buses', name: 'School bus inspections', tag: 'Rebuild a timeline', dot: '#E85D4A', ink: '#B23A2B', h: 624, landing: false, text: 'How a skipped re-test led to a brake failure on Route 9, step by step.' },
  { slug: 'stuxnet', name: 'Stuxnet: the worm that sabotaged Natanz', tag: 'Map a long story', dot: '#3B82F6', ink: '#1E40AF', h: 750, landing: true, text: 'A fully sourced investigation: 29 cards, real documents and photographs.' },
] as const;

export const exampleMeta = (name: string) => EXAMPLE_META.find((e) => e.name === name);
