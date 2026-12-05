import type { Edge } from '@xyflow/react';
import type { CardData, CardNode, ChecklistItem, EdgeData, Marker, Project, Section } from './types';

// A researched example board. Facts are sourced from the documents linked on the cards, above all
// the 1959 decision to close the case (case file vol. 1, p. 387, public domain on Wikimedia Commons).
// Contested accounts are kept as "alleged" and explanations as "hypothesis", never "verified".
// Quotes from the case file are our translations; the Russian original is kept next to them.
//
// Colour marks the zone: green verified evidence, purple explanations, amber the investigations,
// blue the nine who died, red the open question at the centre.

const IMG = '/examples/dyatlov';
const COMMONS = 'https://commons.wikimedia.org/wiki/File:';

const note = (title: string, text: string, pinned = true): Section => ({ id: `n-${title}`, type: 'text', title, text, pinned });
const quote = (title: string, text: string, pinned = true): Section => ({ id: `q-${title}`, type: 'quote', title, text, pinned });
const points = (title: string, marker: Marker, list: string[], pinned = true): Section =>
  ({ id: `p-${title}`, type: 'points', title, marker, pinned, items: list.map((text, i) => ({ id: `${i}`, text, done: false })) });
const checklist = (title: string, list: [string, boolean][], pinned = true): Section =>
  ({ id: `c-${title}`, type: 'checklist', title, pinned, items: list.map(([text, done], i): ChecklistItem => ({ id: `${i}`, text, done })) });
const link = (url: string, text?: string, pinned = true): Section => ({ id: `l-${url}`, type: 'link', title: 'Link', url, text, pinned });
const victim = (title: string): CardData => ({ kind: 'person', shape: 'circle', color: 'blue', title, tags: ['people'] });

type Spec = [id: string, x: number, y: number, data: CardData, size?: [width: number, height: number]];

const specs: Spec[] = [
  // ── Start ──────────────────────────────────────────────────────────────────────────────
  ['start', 0, 0, { kind: 'note', start: true, color: 'blue', title: 'Dyatlov Pass, 1959: what we know and what we don’t', tags: ['guide'],
    summary: 'Nine hikers died on a mountain in the northern Urals. Here is what the records show, and what is still guesswork.',
    sections: [
      note('How to read it', 'Top: the night, left to right. Middle: where they were found. Bottom left: the explanations. Bottom right: the investigations.'),
      note('Statuses', '## What the statuses mean\n\n- **Verified**: in the 1959 case file or undisputed.\n- **Alleged**: reported, but contested or unconfirmed.\n- **Hypothesis**: an explanation, not a finding.\n- **Open question**: still unexplained.\n\n## Colours\n\nGreen: verified evidence. Purple: explanations. Amber: the investigations. Blue: the nine who died.\n\nQuotes from the case file are our translations, with the Russian original beside them. Use **Filter** to show one tag at a time.', false),
    ] }],

  // ── The group and the route ────────────────────────────────────────────────────────────
  ['yudin', 80, -560, { kind: 'person', shape: 'circle', color: 'green', title: 'Yuri Yudin', summary: 'Turned back ill on 28 January; the only survivor', tags: ['people'] }],
  ['group', 80, -330, { kind: 'org', shape: 'square', color: 'blue', title: 'The Dyatlov group', summary: 'Ural Polytechnic Institute', tags: ['people'],
    sections: [points('The nine who died', 'number', ['Igor Dyatlov', 'Zinaida Kolmogorova', 'Lyudmila Dubinina', 'Alexander Kolevatov', 'Rustem Slobodin',
      'Yuri Krivonischenko', 'Yuri Doroshenko', 'Nicolai Thibeaux-Brignolle', 'Semyon Zolotaryov'], false)] }],
  ['vizhay', 330, -600, { kind: 'place', shape: 'pill', title: 'Vizhay', location: 'Vizhay, Sverdlovsk Oblast, Russia', map: 'https://www.google.com/maps/search/?api=1&query=Vizhay%2C%20Sverdlovsk%20Oblast', summary: 'Last inhabited settlement on the route', tags: ['places'] }],
  ['kholat', 540, -600, { kind: 'place', shape: 'pill', title: 'Kholat Syakhl', location: 'Kholat Syakhl, northern Urals', map: 'https://www.google.com/maps/search/?api=1&query=Kholat%20Syakhl', summary: 'Mansi for “Dead Mountain”. The case file calls it height 1079.', tags: ['places'] }],
  ['otorten', 820, -600, { kind: 'place', shape: 'pill', title: 'Otorten', location: 'Mount Otorten, northern Urals', map: 'https://www.google.com/maps/search/?api=1&query=Otorten%20mountain', summary: 'The goal of the trek, never reached', tags: ['places'] }],
  ['tentmap', 330, -500, { kind: 'image', title: 'Where the tent stood', src: `${IMG}/tent-map.jpg`, summary: 'Contour map of the tent site on the slope of Kholat Syakhl',
    author: 'Merikanto, CC BY-SA 4.0', url: `${COMMONS}Dyatlov_pass_incident_accurate_mountain_and_tent_map_1.svg`, tags: ['places'] }, [430, 300]],
  ['tentphoto', 860, -540, { kind: 'image', color: 'green', title: 'The tent as searchers found it', date: '1959-02-26', src: `${IMG}/tent.jpg`,
    summary: 'The tent on the slope, cut open and half buried in snow', author: 'Soviet investigators, public domain', url: `${COMMONS}Dyatlov_Pass_incident_02.jpg`, tags: ['evidence'] }, [480, 460]],

  // ── The night and the search ───────────────────────────────────────────────────────────
  ['trek', 300, 0, { kind: 'event', title: 'The trek sets out on skis', date: '1959-01-27', summary: 'A grade-three route toward Otorten', tags: ['events'] }],
  ['camp', 600, 0, { kind: 'event', title: 'Tent pitched on the open slope', date: '1959-02-01', summary: 'Diaries and photos stop here', tags: ['events'] }],
  ['flee', 900, 0, { kind: 'claim', status: 'verified', color: 'green', title: 'They cut the tent open from inside and fled', tags: ['events', 'evidence'],
    sections: [points('Left behind', 'dot', ['Boots and most outer clothing', 'Food, axes and the stove']), note('Outside', 'Footprints of socks and bare feet led downhill in an orderly line.')] }],
  ['found1', 1300, 0, { kind: 'event', title: 'Tent found; five bodies over the next week', date: '1959-02-26', tags: ['events'] }],
  ['found2', 2050, 0, { kind: 'event', title: 'The last four found in a ravine', summary: 'May 1959, under several metres of snow', tags: ['events'] }],
  ['injuries', 2350, 0, { kind: 'claim', status: 'verified', color: 'green', title: 'Severe internal injuries, no external wounds', tags: ['evidence'],
    sections: [points('From the case file', 'dot', ['Thibeaux-Brignolle: skull', 'Zolotaryov: five ribs', 'Dubinina: ribs']),
      note('Details', 'Thibeaux-Brignolle: a depressed skull fracture, 3 × 7 cm. Zolotaryov: ribs 2–6 broken on the right, which killed him. Dubinina: broken ribs. Most of the nine died of hypothermia.', false)] }],
  ['radiation', 2650, 0, { kind: 'claim', status: 'verified', color: 'green', title: 'Radioactivity on some of the clothing', tags: ['evidence'],
    sections: [link('https://www.history.com/news/dyatlov-pass-incident-soviet-hiker-death-mystery', 'History.com')] }],
  ['thorium', 3020, 0, { kind: 'claim', status: 'hypothesis', color: 'purple', title: 'It came from thorium in lantern mantles', tags: ['explanations'],
    sections: [note('Or', 'Krivonischenko had worked at a nuclear plant, and his clothes may have carried it from there.')] }],

  // ── Where they were found ──────────────────────────────────────────────────────────────
  ['cedar', 1095, 290, { kind: 'place', shape: 'pill', title: 'Under a cedar', location: 'Below Dyatlov Pass', map: 'https://www.google.com/maps/search/?api=1&query=61.7547,59.4628', summary: '1.5 km downhill from the tent', tags: ['places'] }],
  ['doroshenko', 1050, 370, victim('Yuri Doroshenko')],
  ['krivonischenko', 1200, 370, victim('Yuri Krivonischenko')],
  ['slopeplace', 1512, 290, { kind: 'place', shape: 'pill', title: 'On the way back to the tent', location: 'Dyatlov Pass', map: 'https://www.google.com/maps/search/?api=1&query=61.7547,59.4628', tags: ['places'] }],
  ['dyatlov', 1460, 370, { ...victim('Igor Dyatlov'), summary: 'Group leader, 23',
    src: `${IMG}/igor-dyatlov.jpg`, frame: { x: 52, y: 42, zoom: 1.5 },
    author: 'Petr Bartolomey, January 1958, CC BY-SA 2.0', url: `${COMMONS}%D0%9F%D0%BE%D1%85%D0%BE%D0%B4_%D0%BD%D0%B0_%D0%9F%D1%80%D0%B8%D0%BF%D0%BE%D0%BB%D1%8F%D1%80%D0%BD%D1%8B%D0%B9_%D0%A3%D1%80%D0%B0%D0%BB_(%D1%8F%D0%BD%D0%B2%D0%B0%D1%80%D1%8C_1958_%D0%B3%D0%BE%D0%B4%D0%B0)_-_51906847458.jpg` }],
  ['kolmogorova', 1610, 370, victim('Zinaida Kolmogorova')],
  ['slobodin', 1760, 370, victim('Rustem Slobodin')],
  ['ravine', 2330, 290, { kind: 'place', shape: 'pill', title: 'In a ravine', location: 'Below Dyatlov Pass', map: 'https://www.google.com/maps/search/?api=1&query=61.7547,59.4628', summary: 'Some wore clothes cut from the others', tags: ['places'] }],
  ['dubinina', 2120, 370, victim('Lyudmila Dubinina')],
  ['zolotaryov', 2270, 370, victim('Semyon Zolotaryov')],
  ['thibeaux', 2420, 370, victim('Nicolai Thibeaux-Brignolle')],
  ['kolevatov', 2570, 370, victim('Alexander Kolevatov')],

  // ── The central question and the explanations ──────────────────────────────────────────
  ['why', 450, 320, { kind: 'claim', status: 'question', color: 'red', title: 'What made nine experienced hikers leave a warm tent at −25 °C?', tags: ['explanations'],
    sections: [checklist('What would settle it', [['Snow on the tent that night', false], ['No one else nearby', true], ['Why walk 1.5 km downhill?', false]])] }],
  ['mansi', 0, 640, { kind: 'claim', status: 'alleged', title: 'Local Mansi hunters attacked them', tags: ['explanations'],
    sections: [quote('Ruled out in 1959', 'The Mansi, who live 80–100 km away, are friendly to Russians and give hikers lodging. In winter they consider the place unsuitable for hunting.')] }],
  ['infrasound', 300, 640, { kind: 'claim', status: 'hypothesis', color: 'purple', title: 'Wind over the peak made infrasound that caused panic', tags: ['explanations'] }],
  ['slab', 600, 640, { kind: 'claim', status: 'hypothesis', color: 'purple', title: 'A small, delayed slab avalanche hit the tent', tags: ['explanations'],
    sections: [
      points('For', 'tick', ['Model matches the injuries', 'Tent was cut into the slope', 'The 2020 inquiry agrees']),
      points('Against', 'cross', ['No avalanche debris seen', 'Tent left partly standing', 'Slope may be too gentle']),
      note('In full', 'For: a 2021 model of a small slab reproduces the chest and skull injuries; cutting the tent platform into the slope could release snow hours later; the 2020 inquiry reached the same conclusion.\n\nAgainst: searchers in 1959 reported no avalanche debris; the tent was found partly standing; critics say the slope is too gentle for a slab.', false),
    ] }],
  ['military', 900, 640, { kind: 'claim', status: 'hypothesis', color: 'purple', title: 'A weapons or rocket test nearby', tags: ['explanations'],
    sections: [note('Why people think so', 'The radiation and reports of lights in the sky. No document links a test to that place and night.')] }],

  // The slab question
  ['paper2021', 300, 1000, { kind: 'document', title: 'Mechanisms of slab avalanche release and impact in the Dyatlov Pass incident in 1959', tags: ['sources'],
    author: 'Johan Gaume, Alexander M. Puzrin', publisher: 'Communications Earth & Environment', published: '2021-01-28', reference: 'vol. 2, article 10',
    excerpt: 'We do not claim to have solved the Dyatlov Pass mystery, as no one survived to tell the story.', url: 'https://www.nature.com/articles/s43247-020-00081-8' }],
  ['slope', 600, 1000, { kind: 'claim', status: 'question', title: 'Was the slope steep enough for an avalanche?', tags: ['explanations'],
    sections: [note('Both sides', 'Critics say slabs rarely release on a slope this gentle. The 2021 study argues that wind-blown snow and the cut for the tent made a small slab possible.'),
      link('https://www.nature.com/articles/s43247-022-00393-x', '2022 follow-up study')] }],
  ['slopemap', 560, 1300, { kind: 'image', title: 'Slope angles around the tent', src: `${IMG}/slope-map.jpg`, summary: 'Slope in degrees from elevation data; the triangle marks the tent',
    author: 'Merikanto, CC BY-SA 4.0', url: `${COMMONS}Dyatlov_pass_incident_slope_map_1.svg`, tags: ['evidence'] }, [310, 280]],
  ['avalanche2020', 900, 1000, { kind: 'claim', status: 'alleged', color: 'amber', title: '2020 inquiry: a snow slab hit the tent', tags: ['investigation'],
    sections: [note('Reception', 'Presented by prosecutor Andrei Kuryakov in mid-2020. Many relatives and researchers reject it.')] }],
  ['karelin', 900, 1300, { kind: 'document', title: 'Critique of the 2020 avalanche finding', author: 'Vladislav Karelin', publisher: 'dyatlovpass.com', tags: ['sources'],
    sections: [link('https://dyatlovpass.com/karelin-avalanche-myth')] }],

  // ── The investigations ─────────────────────────────────────────────────────────────────
  ['ivanov', 1300, 774, { kind: 'person', shape: 'circle', color: 'amber', title: 'Lev Ivanov', summary: 'Lead investigator, 1959', tags: ['investigation'] }],
  ['closed', 1500, 760, { kind: 'event', color: 'amber', title: 'Case closed: “a compelling natural force”', date: '1959-05-28', tags: ['investigation'],
    sections: [points('The decision found', 'tick', ['No external wounds or fight', 'All valuables left behind', 'Nobody else near height 1079'])] }],
  ['decision', 1820, 720, { kind: 'document', color: 'amber', title: 'Decision to close the criminal case', src: `${IMG}/decision-quote.jpg`, tags: ['investigation', 'sources'],
    author: 'L. N. Ivanov', publisher: 'Sverdlovsk regional prosecutor’s office', published: '1959-05-28', reference: 'case file vol. 1, p. 387',
    url: `${COMMONS}Dyatlov.Volume_1.Page_387.jpg`,
    sections: [
      quote('Translation', 'The cause of the hikers’ deaths was a spontaneous force which they were unable to overcome.'),
      quote('Original', 'причиной гибели туристов явилась стихийная сила, преодолеть которую туристы были не в состоянии', false),
      note('Also on this page', 'Officials at the institute and the sports club were punished for poor organisation, but the decision found no link between their failings and the deaths.', false),
    ] }, [340, 520]],
  ['cover', 2200, 720, { kind: 'image', color: 'amber', title: 'The case file: “On the deaths of hikers near Mount Otorten”', src: `${IMG}/case-file-cover.jpg`, tags: ['investigation'],
    summary: 'Original cover of the 1959 criminal case', author: 'Sverdlovsk regional prosecutor’s office, public domain', url: `${COMMONS}Dyatlov.Volume_1.Original_cover.jpg` }, [250, 430]],
  ['ordered', 1500, 1060, { kind: 'claim', status: 'alleged', color: 'amber', title: 'Ivanov was ordered to close the case and keep it secret', tags: ['investigation'],
    sections: [note('Source', 'Ivanov said so himself in a 1990 article, which also described glowing spheres in the sky. It rests on his word.'),
      link('https://www.themoscowtimes.com/archive/the-deadly-case-of-9-fleeing-skiers', 'The Moscow Times')] }],
  ['reopened', 1200, 1060, { kind: 'event', color: 'amber', title: 'Russian prosecutors reopen the case (2019)', tags: ['investigation'] }],
];

const nodes: CardNode[] = specs.map(([id, x, y, data, size]) => ({ id, type: 'card', position: { x, y }, data, ...(size && { width: size[0], height: size[1] }) }));

const pos = Object.fromEntries(nodes.map((n) => [n.id, n.position]));
// Connect on the sides that face each other, unless the sides are given.
const edge = (source: string, target: string, label: string, data?: EdgeData, sides?: [string, string]): Edge => {
  const dx = pos[target].x - pos[source].x, dy = pos[target].y - pos[source].y;
  const [sourceHandle, targetHandle] = sides ?? (Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? ['r', 'l'] : ['l', 'r']) : (dy > 0 ? ['b', 't'] : ['t', 'b']));
  return { id: `${source}-${target}`, source, target, label, sourceHandle, targetHandle, ...(data && { data }) };
};
const supports: EdgeData = { color: 'green' };
const against: EdgeData = { color: 'red' };
const ruledOut: EdgeData = { color: 'red', line: 'dashed' };
const plain: EdgeData = { arrows: 'none' };
const down: [string, string] = ['b', 't'];

const edges: Edge[] = [
  edge('start', 'trek', '', { color: 'blue' }),
  // The group and the route
  edge('yudin', 'group', 'turned back', { ...plain, line: 'dashed' }), edge('group', 'trek', '', undefined, down),
  edge('vizhay', 'kholat', ''), edge('kholat', 'otorten', 'never reached', { line: 'dashed' }),
  edge('camp', 'tentmap', '', plain, ['t', 'b']),
  // The night and the search
  edge('trek', 'camp', ''), edge('camp', 'flee', 'that night'), edge('flee', 'found1', ''), edge('found1', 'tentphoto', '', plain, ['t', 'b']),
  edge('found1', 'found2', ''), edge('found2', 'injuries', ''), edge('injuries', 'radiation', ''), edge('radiation', 'thorium', 'explained by?'),
  // Where they were found
  edge('found1', 'cedar', '', plain, down), edge('found1', 'slopeplace', '', plain, down), edge('found2', 'ravine', '', plain, down),
  ...([['cedar', ['doroshenko', 'krivonischenko']], ['slopeplace', ['dyatlov', 'kolmogorova', 'slobodin']], ['ravine', ['dubinina', 'zolotaryov', 'thibeaux', 'kolevatov']]] as const)
    .flatMap(([place, people]) => people.map((person) => edge(place, person, '', plain, down))),
  // The central question
  edge('flee', 'why', 'raises', undefined, ['b', 'r']),
  edge('why', 'mansi', 'ruled out', ruledOut, down), edge('why', 'infrasound', '', { color: 'purple' }, down),
  edge('why', 'slab', '', { color: 'purple' }, down), edge('why', 'military', '', { color: 'purple' }, down),
  edge('paper2021', 'slab', 'models', supports, ['t', 'l']), edge('slope', 'slab', 'challenges', ruledOut), edge('slopemap', 'slope', '', plain),
  edge('avalanche2020', 'slab', 'backs', supports, ['t', 'r']), edge('karelin', 'avalanche2020', 'disputes', against),
  // The investigations
  edge('ivanov', 'closed', ''), edge('closed', 'decision', '', plain), edge('decision', 'cover', '', plain),
  edge('closed', 'ordered', 'later said'), edge('ordered', 'reopened', '60 years later'), edge('reopened', 'avalanche2020', 'concluded'),
];

export const dyatlov = (): Omit<Project, 'id' | 'name'> => ({ nodes, edges });
