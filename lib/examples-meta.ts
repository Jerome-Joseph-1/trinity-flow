/** How each example project is presented on the landing and home pages. `name` matches EXAMPLES in templates.ts.
 *  The landing page shows the ones with `landing: true`, two to a row. */
export const EXAMPLE_META = [
  { slug: 'dyatlov', name: 'Dyatlov Pass, 1959: what we know and what we don’t', tag: 'Weigh the theories', dot: '#7652D6', ink: '#5B3BB8', h: 750, landing: true, text: 'Nine hikers, one night, no survivors: the 1959 case file, every theory, and what’s verified versus guessed.' },
  { slug: 'stuxnet', name: 'Stuxnet: the worm that sabotaged Natanz', tag: 'Map a long story', dot: '#3B82F6', ink: '#1E40AF', h: 750, landing: true, text: 'A fully sourced investigation: 29 cards, real documents and photographs.' },
] as const;

export const exampleMeta = (name: string) => EXAMPLE_META.find((e) => e.name === name);
