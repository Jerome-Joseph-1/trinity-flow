import type { Edge } from '@xyflow/react';
import type { CardData, CardNode, EdgeData, Project, Section } from './types';

// A researched example board. Facts are sourced from the documents linked on the cards;
// contested accounts are kept as "alleged" and explanations as "hypothesis", never "verified".
const t = (text: string, title = 'Notes'): Section[] => [{ id: 's1', type: 'text', title, text }];

// Lanes: y=-320 the group, y=0 what happened, y=340 the investigations, y=680 explanations, y=1000 sources.
const nodes: CardNode[] = ([
  ['start', 0, 0, { kind: 'note', start: true, title: 'Dyatlov Pass, 1959: what we know and what we don’t', summary: 'Nine hikers died on a Ural mountainside. Follow the middle lane for the events, the lower lanes for the explanations and how well each holds up.', tags: ['guide'],
    sections: t('Statuses: Verified = in the case files and undisputed. Alleged = reported, but contested or unconfirmed. Hypothesis = an explanation, not a finding. Open question = still unexplained.\n\nCopy this board and add your own sources.', 'How to read this board') }],

  // The group
  ['group', 340, -320, { kind: 'org', shape: 'square', title: 'The Dyatlov group', summary: 'Students and graduates of the Ural Polytechnic Institute, Sverdlovsk', tags: ['people'],
    sections: [{ id: 's1', type: 'points', marker: 'number', title: 'The nine who died', pinned: true, items: [
      'Igor Dyatlov (leader)', 'Zinaida Kolmogorova', 'Lyudmila Dubinina', 'Alexander Kolevatov', 'Rustem Slobodin',
      'Yuri Krivonischenko', 'Yuri Doroshenko', 'Nicolai Thibeaux-Brignolle', 'Semyon Zolotaryov'].map((text, i) => ({ id: `m${i}`, text, done: true })) }] }],
  ['dyatlov', 680, -306, { kind: 'person', shape: 'circle', title: 'Igor Dyatlov', summary: 'Group leader, 23', tags: ['people'] }],
  ['yudin', 0, -306, { kind: 'person', shape: 'circle', title: 'Yuri Yudin', summary: 'Turned back ill on 28 January; the only survivor. Died 2013.', tags: ['people'] }],

  // What happened
  ['trek', 340, 0, { kind: 'event', title: 'Ski trek toward Otorten mountain sets out', date: '1959-01-27', summary: 'A grade-three route in the northern Urals', tags: ['events'] }],
  ['camp', 680, 0, { kind: 'event', title: 'Tent pitched on the slope of Kholat Syakhl', date: '1959-02-01', summary: 'Last entries in diaries and photos are from this day', tags: ['events'] }],
  ['flee', 1020, 0, { kind: 'claim', status: 'verified', title: 'They cut the tent open from inside and left in socks or barefoot', tags: ['events'],
    sections: t('Search parties found the tent slashed from the inside, boots and most outer clothing still in it, and footprints leading downhill in an orderly line.') }],
  ['why', 1360, 0, { kind: 'claim', status: 'question', title: 'What made nine experienced hikers leave a warm tent at −25 °C?', tags: ['events'],
    sections: [{ id: 's1', type: 'checklist', title: 'Leads', pinned: true, items: [
      { id: 'a', text: 'Snow slab on the tent (2020 inquiry, 2021 study)', done: false },
      { id: 'b', text: 'Something seen or heard outside', done: false },
      { id: 'c', text: 'Explain why they walked about 1.5 km downhill', done: false }] }] }],
  ['found1', 1700, 0, { kind: 'event', title: 'Tent found; first five bodies over the next weeks', date: '1959-02-26', summary: 'Two under a cedar tree; Dyatlov, Kolmogorova and Slobodin between the cedar and the tent, as if heading back', tags: ['events'] }],
  ['found2', 2040, 0, { kind: 'event', title: 'Last four found in a ravine under deep snow', summary: 'Early May 1959. Dubinina, Zolotaryov, Thibeaux-Brignolle and Kolevatov, some wearing clothes taken from the others', tags: ['events'] }],
  ['injuries', 2380, 0, { kind: 'claim', status: 'verified', title: 'Three in the ravine had severe injuries without external wounds', tags: ['evidence'],
    sections: t('Thibeaux-Brignolle had a major skull fracture; Dubinina and Zolotaryov had broken ribs. Most of the nine died of hypothermia.') }],

  // Investigations
  ['ivanov', 340, 354, { kind: 'person', shape: 'circle', title: 'Lev Ivanov', summary: 'Lead investigator, 1959', tags: ['investigation'] }],
  ['closed', 680, 340, { kind: 'event', title: 'Case closed: “a compelling natural force”', summary: 'May 1959. No crime found; the files were kept from the public for decades', tags: ['investigation'] }],
  ['ordered', 1020, 340, { kind: 'claim', status: 'alleged', title: 'Ivanov was ordered to close the case and keep it secret', tags: ['investigation'],
    sections: t('Ivanov said this himself in a 1990 article, which also described glowing spheres in the sky. No order has been published.') }],
  ['radiation', 2380, 340, { kind: 'claim', status: 'verified', title: 'Tests found radioactivity on some of the clothing', tags: ['evidence'] }],
  ['reopened', 1360, 340, { kind: 'event', title: 'Russian prosecutors reopen the case (2019)', tags: ['investigation'] }],
  ['avalanche2020', 1700, 340, { kind: 'claim', status: 'alleged', title: '2020 inquiry: a snow slab hit the tent, then poor visibility', tags: ['investigation'],
    sections: t('Presented by prosecutor Andrei Kuryakov in mid-2020. Many relatives and researchers reject it.') }],

  // Explanations
  ['slab', 1700, 680, { kind: 'claim', status: 'hypothesis', title: 'A small, delayed slab avalanche hit the tent', tags: ['explanations'],
    sections: t('Gaume and Puzrin (2021) model a slab released hours after the hikers cut into the slope, and show it could cause the chest and skull injuries. The authors say it is plausible, not proven.') }],
  ['slope', 2040, 680, { kind: 'claim', status: 'question', title: 'Was the slope steep enough for an avalanche?', tags: ['explanations'],
    sections: t('Critics say it is under 30°, too shallow; searchers in 1959 saw no avalanche debris, and the tent was still standing. The 2021 study and later expeditions argue small slabs can release there.') }],
  ['thorium', 2380, 680, { kind: 'claim', status: 'hypothesis', title: 'The radiation came from thorium in lantern mantles', tags: ['explanations'],
    sections: t('Krivonischenko had worked at a nuclear site, which could also explain it.') }],
  ['military', 2720, 680, { kind: 'claim', status: 'hypothesis', title: 'A weapons or rocket test nearby', tags: ['explanations'],
    sections: t('Popular because of the radiation and reports of lights in the sky. No document links a test to that place and night.') }],
  ['infrasound', 1360, -320, { kind: 'claim', status: 'hypothesis', title: 'Wind over the dome-shaped peak made infrasound that caused panic', tags: ['explanations'] }],
  ['mansi', 1020, -320, { kind: 'claim', status: 'alleged', title: 'Local Mansi hunters attacked them', tags: ['explanations'],
    sections: t('Suspected in 1959 and ruled out by the original investigation: there were no other footprints and no signs of a fight.') }],

  // Sources
  ['paper2021', 1700, 1000, { kind: 'document', title: 'Mechanisms of slab avalanche release and impact in the Dyatlov Pass incident in 1959', author: 'Johan Gaume, Alexander M. Puzrin', publisher: 'Communications Earth & Environment', published: '2021-01-28', reference: 'vol. 2, article 10', url: 'https://www.nature.com/articles/s43247-020-00081-8' }],
  ['paper2022', 2040, 1000, { kind: 'document', title: 'Follow-up: avalanches observed at Dyatlov Pass (2022)', publisher: 'Communications Earth & Environment', url: 'https://www.nature.com/articles/s43247-022-00393-x' }],
  ['natgeo', 1360, 1000, { kind: 'source', title: 'Has science solved one of history’s greatest adventure mysteries?', publisher: 'National Geographic', published: '2021-01-28', url: 'https://www.nationalgeographic.com/science/article/has-science-solved-history-greatest-adventure-mystery-dyatlov' }],
  ['karelin', 2040, 340, { kind: 'source', title: 'Critique of the 2020 avalanche finding', author: 'Vladislav Karelin', publisher: 'dyatlovpass.com', url: 'https://dyatlovpass.com/karelin-avalanche-myth' }],
  ['moscowtimes', 1020, 680, { kind: 'source', title: 'The deadly case of 9 fleeing skiers', publisher: 'The Moscow Times', url: 'https://www.themoscowtimes.com/archive/the-deadly-case-of-9-fleeing-skiers' }],
  ['history', 2720, 340, { kind: 'source', title: 'Dyatlov Pass incident: the Soviet hiker death mystery', publisher: 'History.com', url: 'https://www.history.com/news/dyatlov-pass-incident-soviet-hiker-death-mystery' }],
  ['epfl', 1700, 1300, { kind: 'source', title: 'Using science to explore a 60-year-old Russian mystery', publisher: 'EPFL', url: 'https://longread.epfl.ch/en/dossier/q' }],
] as [string, number, number, CardData][]).map(([id, x, y, data]) => ({ id, type: 'card', position: { x, y }, data }));

const pos = Object.fromEntries(nodes.map((n) => [n.id, n.position]));
// Connect on the sides that face each other.
const link = (source: string, target: string, label: string, data?: EdgeData): Edge => {
  const dx = pos[target].x - pos[source].x, dy = pos[target].y - pos[source].y;
  const [sourceHandle, targetHandle] = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? ['r', 'l'] : ['l', 'r']) : (dy > 0 ? ['b', 't'] : ['t', 'b']);
  return { id: `${source}-${target}`, source, target, label, sourceHandle, targetHandle, ...(data ? { data } : {}) };
};

const edges: Edge[] = [
  link('start', 'trek', 'start here'),
  link('dyatlov', 'group', 'led'), link('yudin', 'group', 'left'), link('group', 'trek', 'set out on'),
  link('trek', 'camp', 'then'), link('camp', 'flee', 'that night'), link('flee', 'why', 'raises'), link('why', 'found1', 'searchers found'),
  link('found1', 'found2', 'then'), link('found2', 'injuries', 'showed'),
  link('mansi', 'flee', 'ruled out', { color: 'red', line: 'dashed' }), link('infrasound', 'why', 'one answer to'),
  link('ivanov', 'closed', 'concluded'), link('closed', 'ordered', 'later said'), link('ordered', 'reopened', '60 years later'),
  link('reopened', 'avalanche2020', 'concluded'), link('karelin', 'avalanche2020', 'disputes', { color: 'red' }),
  link('injuries', 'radiation', 'also examined'), link('history', 'radiation', 'reports'),
  link('avalanche2020', 'slab', 'tested by', { color: 'blue' }), link('slope', 'slab', 'challenges', { color: 'red', line: 'dashed' }),
  link('radiation', 'thorium', 'explained by?'), link('radiation', 'military', 'cited by'),
  link('moscowtimes', 'ordered', 'reports'),
  link('paper2021', 'slab', 'argues'), link('paper2022', 'slope', 'addresses'), link('natgeo', 'paper2021', 'reports'), link('epfl', 'paper2021', 'explains'),
];

export const dyatlov = (): Omit<Project, 'id' | 'name'> => ({ nodes, edges });
