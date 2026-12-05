import type { Edge } from '@xyflow/react';
import type { CardData, CardNode, ChecklistItem, EdgeData, Marker, Project, Section } from './types';

// A researched example board. Facts are sourced from the documents linked on the cards, above all
// the 1959 decision to close the case (case file vol. 1, p. 387, public domain on Wikimedia Commons).
// Contested accounts are kept as "alleged" and explanations as "hypothesis", never "verified".
// Quotes from the case file are our translations; the Russian original is kept next to them.

const IMG = '/examples/dyatlov';
const COMMONS = 'https://commons.wikimedia.org/wiki/File:';

const note = (title: string, text: string, pinned = true): Section => ({ id: `n-${title}`, type: 'text', title, text, pinned });
const quote = (title: string, text: string, pinned = true): Section => ({ id: `q-${title}`, type: 'quote', title, text, pinned });
const points = (title: string, marker: Marker, list: string[], pinned = true): Section =>
  ({ id: `p-${title}`, type: 'points', title, marker, pinned, items: list.map((text, i) => ({ id: `${i}`, text, done: false })) });
const checklist = (title: string, list: [string, boolean][], pinned = true): Section =>
  ({ id: `c-${title}`, type: 'checklist', title, pinned, items: list.map(([text, done], i): ChecklistItem => ({ id: `${i}`, text, done })) });
const link = (url: string, text?: string, pinned = true): Section => ({ id: `l-${url}`, type: 'link', title: 'Link', url, text, pinned });

const nodes: CardNode[] = ([
  // ── Start ──────────────────────────────────────────────────────────────────────────────
  ['start', 0, 0, { kind: 'note', start: true, color: 'blue', title: 'Dyatlov Pass, 1959: what we know and what we don’t', tags: ['guide'],
    summary: 'Nine hikers died on a mountain in the northern Urals. Here is what the records show, and what is still guesswork.',
    sections: [
      note('How to read this board', 'Top: the route. Middle row: the night and the search, left to right. Bottom left: the explanations. Bottom right: the 1959 investigation and its 2019 reopening.'),
      note('Statuses', '## What the statuses mean\n\n- **Verified**: in the 1959 case file or undisputed.\n- **Alleged**: reported, but contested or unconfirmed.\n- **Hypothesis**: an explanation, not a finding.\n- **Open question**: still unexplained.\n\nQuotes from the case file are our translations, with the Russian original beside them.\n\nUse **Filter** to show one tag at a time: *events*, *evidence*, *explanations*, *investigation*, *sources*.', false),
    ] }],

  // ── The group and the route ────────────────────────────────────────────────────────────
  ['dyatlov', 0, -660, { kind: 'person', shape: 'circle', title: 'Igor Dyatlov', summary: 'Group leader, 23', tags: ['people'] }],
  ['yudin', -340, -306, { kind: 'person', shape: 'circle', title: 'Yuri Yudin', summary: 'Turned back ill on 28 January; the only survivor. Died 2013.', tags: ['people'] }],
  ['group', 0, -320, { kind: 'org', shape: 'square', title: 'The Dyatlov group', summary: 'Ural Polytechnic Institute, Sverdlovsk', tags: ['people'],
    sections: [points('The nine who died', 'number', ['Igor Dyatlov', 'Zinaida Kolmogorova', 'Lyudmila Dubinina', 'Alexander Kolevatov', 'Rustem Slobodin',
      'Yuri Krivonischenko', 'Yuri Doroshenko', 'Nicolai Thibeaux-Brignolle', 'Semyon Zolotaryov'], false)] }],
  ['vizhay', 340, -300, { kind: 'place', shape: 'pill', title: 'Vizhay', summary: 'Last inhabited settlement on the route', tags: ['places'] }],
  ['kholat', 680, -300, { kind: 'place', shape: 'pill', title: 'Kholat Syakhl (height 1079)', summary: 'Mansi for “Dead Mountain”. The case file calls it height 1079.', tags: ['places'] }],
  ['otorten', 1020, -300, { kind: 'place', shape: 'pill', title: 'Otorten', summary: 'The goal of the trek, never reached', tags: ['places'] }],
  ['tentmap', 560, -760, { kind: 'image', title: 'Where the tent stood', src: `${IMG}/tent-map.jpg`, summary: 'Contour map of the tent site on the slope of Kholat Syakhl',
    author: 'Merikanto, CC BY-SA 4.0', url: `${COMMONS}Dyatlov_pass_incident_accurate_mountain_and_tent_map_1.svg`, tags: ['places'] }],

  // ── The night and the search ───────────────────────────────────────────────────────────
  ['trek', 340, 0, { kind: 'event', title: 'The trek sets out on skis', date: '1959-01-27', summary: 'A grade-three route toward Otorten', tags: ['events'] }],
  ['camp', 680, 0, { kind: 'event', title: 'Tent pitched on the slope of Kholat Syakhl', date: '1959-02-01', tags: ['events'],
    sections: [note('Why there', 'They camped on the open slope rather than in the forest below. Diaries and photos stop on this day.')] }],
  ['flee', 1020, 0, { kind: 'claim', status: 'verified', title: 'They cut the tent open from inside and left in socks or barefoot', tags: ['events', 'evidence'],
    sections: [points('Found at the tent', 'dot', ['Boots and most outer clothing', 'Food, axes and the stove', 'Footprints leading downhill'])] }],
  ['tentphoto', 1360, -420, { kind: 'image', title: 'The tent as searchers found it', date: '1959-02-26', src: `${IMG}/tent.jpg`, summary: 'The tent on the slope, cut open and half buried in snow',
    author: 'Soviet investigators, public domain', url: `${COMMONS}Dyatlov_Pass_incident_02.jpg`, tags: ['evidence'] }],
  ['found1', 1360, 0, { kind: 'event', title: 'Tent found; five bodies over the next week', date: '1959-02-26', tags: ['events'] }],
  ['found2', 1700, 0, { kind: 'event', title: 'The last four found in a ravine', summary: 'May 1959, under several metres of snow', tags: ['events'] }],
  ['injuries', 2040, 0, { kind: 'claim', status: 'verified', title: 'Severe internal injuries, but no external wounds', tags: ['evidence'],
    sections: [points('From the case file', 'dot', ['Thibeaux-Brignolle: skull', 'Zolotaryov: five ribs', 'Dubinina: ribs']),
      note('Details', 'Thibeaux-Brignolle: a depressed skull fracture, 3 × 7 cm. Zolotaryov: ribs 2–6 broken on the right, which killed him. Dubinina: broken ribs. Most of the nine died of hypothermia.', false)] }],
  ['radiation', 2380, 0, { kind: 'claim', status: 'verified', title: 'Tests found radioactivity on some of the clothing', tags: ['evidence'] }],
  ['history', 2720, 0, { kind: 'document', title: 'Dyatlov Pass incident: the Soviet hiker death mystery', publisher: 'History.com', tags: ['sources'],
    sections: [link('https://www.history.com/news/dyatlov-pass-incident-soviet-hiker-death-mystery')] }],

  // Where they were found
  ['cedar', 1360, 320, { kind: 'place', title: 'Under a cedar, 1.5 km downhill', tags: ['places'],
    sections: [points('Found here', 'dot', ['Yuri Doroshenko', 'Yuri Krivonischenko'])] }],
  ['slopeplace', 1700, 320, { kind: 'place', title: 'Between the cedar and the tent', summary: 'As if trying to get back', tags: ['places'],
    sections: [points('Found here', 'dot', ['Igor Dyatlov', 'Zinaida Kolmogorova', 'Rustem Slobodin'])] }],
  ['ravine', 2040, 320, { kind: 'place', title: 'A ravine near the cedar', summary: 'Some wore clothes cut from the others', tags: ['places'],
    sections: [points('Found here', 'dot', ['Lyudmila Dubinina', 'Semyon Zolotaryov', 'Nicolai Thibeaux-Brignolle', 'Alexander Kolevatov'])] }],
  ['thorium', 2380, 320, { kind: 'claim', status: 'hypothesis', title: 'The radiation came from thorium in lantern mantles', tags: ['explanations'],
    sections: [note('Or', 'Krivonischenko had worked at a nuclear plant, and his clothes may have carried it from there.')] }],

  // ── The central question and the explanations ──────────────────────────────────────────
  ['why', 1020, 360, { kind: 'claim', status: 'question', color: 'red', title: 'What made nine experienced hikers leave a warm tent at −25 °C?', tags: ['explanations'],
    sections: [checklist('What would settle it', [
      ['Snow on the tent that night', false],
      ['No one else nearby', true],
      ['Why walk 1.5 km downhill?', false]])] }],
  ['mansi', 0, 700, { kind: 'claim', status: 'alleged', title: 'Local Mansi hunters attacked them', tags: ['explanations'],
    sections: [quote('Ruled out in 1959', 'The Mansi, who live 80–100 km away, are friendly to Russians and give hikers lodging. In winter they consider the place unsuitable for hunting.')] }],
  ['infrasound', 340, 700, { kind: 'claim', status: 'hypothesis', title: 'Wind over the dome-shaped peak made infrasound that caused panic', tags: ['explanations'] }],
  ['paper2021', 680, 700, { kind: 'document', title: 'Mechanisms of slab avalanche release and impact in the Dyatlov Pass incident in 1959', tags: ['sources'],
    author: 'Johan Gaume, Alexander M. Puzrin', publisher: 'Communications Earth & Environment', published: '2021-01-28', reference: 'vol. 2, article 10',
    excerpt: 'We do not claim to have solved the Dyatlov Pass mystery, as no one survived to tell the story.', url: 'https://www.nature.com/articles/s43247-020-00081-8' }],
  ['slab', 1020, 700, { kind: 'claim', status: 'hypothesis', color: 'purple', title: 'A small, delayed slab avalanche hit the tent', tags: ['explanations'],
    sections: [
      points('For', 'tick', ['Model matches the injuries', 'Tent was cut into the slope', 'The 2020 inquiry agrees']),
      points('Against', 'cross', ['No avalanche debris seen', 'Tent left partly standing', 'Slope may be too gentle']),
      note('In full', 'For: a 2021 model of a small slab reproduces the chest and skull injuries; cutting the tent platform into the slope could release snow hours later; the 2020 inquiry reached the same conclusion.\n\nAgainst: searchers in 1959 reported no avalanche debris; the tent was found partly standing; critics say the slope is too gentle for a slab.', false),
    ] }],
  ['military', 1360, 700, { kind: 'claim', status: 'hypothesis', title: 'A weapons or rocket test nearby', tags: ['explanations'],
    sections: [note('Why people think so', 'The radiation and reports of lights in the sky. No document links a test to that place and night.')] }],

  // The slab question
  ['slopemap', 680, 1060, { kind: 'image', title: 'Slope angles around the tent', src: `${IMG}/slope-map.jpg`, summary: 'Slope in degrees from elevation data; the triangle marks the tent',
    author: 'Merikanto, CC BY-SA 4.0', url: `${COMMONS}Dyatlov_pass_incident_slope_map_1.svg`, tags: ['evidence'] }],
  ['slope', 1020, 1060, { kind: 'claim', status: 'question', title: 'Was the slope steep enough for an avalanche?', tags: ['explanations'],
    sections: [note('Both sides', 'Critics say slabs rarely release on a slope this gentle. The 2021 study argues that wind-blown snow and the cut for the tent made a small slab possible.')] }],
  ['paper2022', 1020, 1400, { kind: 'document', title: 'Follow-up on avalanches at Dyatlov Pass (2022)', publisher: 'Communications Earth & Environment', tags: ['sources'],
    sections: [link('https://www.nature.com/articles/s43247-022-00393-x')] }],

  // ── The investigations ─────────────────────────────────────────────────────────────────
  ['ivanov', 1700, 714, { kind: 'person', shape: 'circle', title: 'Lev Ivanov', summary: 'Prosecutor-criminalist, Sverdlovsk', tags: ['investigation'] }],
  ['closed', 2040, 700, { kind: 'event', color: 'amber', title: 'Case closed: “a compelling natural force”', date: '1959-05-28', tags: ['investigation'],
    sections: [points('The decision found', 'tick', ['No external wounds or fight', 'All valuables left behind', 'Nobody else near height 1079'])] }],
  ['decision', 2380, 700, { kind: 'document', color: 'amber', title: 'Decision to close the criminal case', src: `${IMG}/decision-quote.jpg`, tags: ['investigation', 'sources'],
    author: 'L. N. Ivanov', publisher: 'Sverdlovsk regional prosecutor’s office', published: '1959-05-28', reference: 'case file vol. 1, p. 387',
    url: `${COMMONS}Dyatlov.Volume_1.Page_387.jpg`,
    sections: [
      quote('Translation', 'The cause of the hikers’ deaths was a spontaneous force which they were unable to overcome.'),
      quote('Original', 'причиной гибели туристов явилась стихийная сила, преодолеть которую туристы были не в состоянии', false),
      note('Also on this page', 'Officials at the institute and the sports club were punished for poor organisation, but the decision found no link between their failings and the deaths.', false),
    ] }],
  ['cover', 2720, 700, { kind: 'image', color: 'amber', title: 'The case file: “On the deaths of hikers near Mount Otorten”', src: `${IMG}/case-file-cover.jpg`, tags: ['investigation'],
    summary: 'Original cover of the 1959 criminal case', author: 'Sverdlovsk regional prosecutor’s office, public domain', url: `${COMMONS}Dyatlov.Volume_1.Original_cover.jpg` }],
  ['ordered', 2040, 1060, { kind: 'claim', status: 'alleged', title: 'Ivanov was ordered to close the case and keep it secret', tags: ['investigation'],
    sections: [note('Source', 'Ivanov said so himself in a 1990 article, which also described glowing spheres in the sky. It rests on his word.')] }],
  ['moscowtimes', 2380, 1060, { kind: 'document', title: 'The deadly case of 9 fleeing skiers', publisher: 'The Moscow Times', tags: ['sources'],
    sections: [link('https://www.themoscowtimes.com/archive/the-deadly-case-of-9-fleeing-skiers')] }],
  ['reopened', 1700, 1060, { kind: 'event', title: 'Russian prosecutors reopen the case (2019)', tags: ['investigation'] }],
  ['avalanche2020', 1360, 1060, { kind: 'claim', status: 'alleged', title: '2020 inquiry: a snow slab hit the tent, then poor visibility', tags: ['investigation'],
    sections: [note('Reception', 'Presented by prosecutor Andrei Kuryakov in mid-2020. Many relatives and researchers reject it.')] }],
  ['karelin', 1360, 1400, { kind: 'document', title: 'Critique of the 2020 avalanche finding', author: 'Vladislav Karelin', publisher: 'dyatlovpass.com', tags: ['sources'],
    sections: [link('https://dyatlovpass.com/karelin-avalanche-myth')] }],
] as [string, number, number, CardData][]).map(([id, x, y, data]) => ({ id, type: 'card', position: { x, y }, data }));

const pos = Object.fromEntries(nodes.map((n) => [n.id, n.position]));
// Connect on the sides that face each other.
const edge = (source: string, target: string, label: string, data?: EdgeData, sides?: [string, string]): Edge => {
  const dx = pos[target].x - pos[source].x, dy = pos[target].y - pos[source].y;
  const [sourceHandle, targetHandle] = sides ?? (Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? ['r', 'l'] : ['l', 'r']) : (dy > 0 ? ['b', 't'] : ['t', 'b']));
  return { id: `${source}-${target}`, source, target, label, sourceHandle, targetHandle, ...(data && { data }) };
};
const supports: EdgeData = { color: 'green' };
const against: EdgeData = { color: 'red' };
const ruledOut: EdgeData = { color: 'red', line: 'dashed' };
const plain: EdgeData = { arrows: 'none' };

const edges: Edge[] = [
  edge('start', 'trek', 'start here', { color: 'blue' }),
  // The group and the route
  edge('dyatlov', 'group', 'led', plain), edge('yudin', 'group', 'turned back from', plain), edge('group', 'trek', 'set out on'),
  edge('trek', 'vizhay', 'from'), edge('vizhay', 'kholat', 'skied to'), edge('kholat', 'otorten', 'heading for', { line: 'dashed' }),
  edge('camp', 'kholat', 'on the slope of', plain), edge('kholat', 'tentmap', 'mapped in', plain),
  // The night and the search
  edge('trek', 'camp', 'then'), edge('camp', 'flee', 'that night'), edge('found1', 'tentphoto', 'photographed', plain), edge('flee', 'found1', 'searchers found'),
  edge('found1', 'found2', 'then'), edge('found2', 'injuries', 'showed'), edge('injuries', 'radiation', 'also tested'), edge('history', 'radiation', 'reports'),
  edge('found1', 'cedar', 'at', plain), edge('found1', 'slopeplace', 'at', plain), edge('found2', 'ravine', 'at', plain), edge('radiation', 'thorium', 'explained by?'),
  // The central question
  edge('flee', 'why', 'raises'),
  edge('mansi', 'why', 'ruled out', ruledOut, ['t', 'l']), edge('infrasound', 'why', 'one answer', undefined, ['t', 'l']), edge('slab', 'why', 'one answer', { color: 'purple' }), edge('military', 'why', 'one answer'),
  edge('paper2021', 'slab', 'models', supports), edge('slope', 'slab', 'challenges', ruledOut), edge('slopemap', 'slope', 'shows', plain), edge('paper2022', 'slope', 'addresses'),
  // The investigations
  edge('ivanov', 'closed', 'decided'), edge('closed', 'decision', 'set out in', plain), edge('decision', 'cover', 'part of', plain),
  edge('closed', 'ordered', 'later said'), edge('moscowtimes', 'ordered', 'reports'), edge('ordered', 'reopened', '60 years later'),
  edge('reopened', 'avalanche2020', 'concluded'), edge('avalanche2020', 'slab', 'backs', supports), edge('karelin', 'avalanche2020', 'disputes', against),
];

export const dyatlov = (): Omit<Project, 'id' | 'name'> => ({ nodes, edges });
