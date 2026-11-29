import type { Edge } from '@xyflow/react';
import type { CardData, CardNode, Project } from './types';

// A researched example board. Facts are sourced from the documents linked on the cards;
// unconfirmed reporting is kept as "alleged" or "hypothesis", never "verified".
const nodes: CardNode[] = ([
  ['start', 0, 340, { kind: 'note', start: true, title: 'Stuxnet, from sabotage to discovery', summary: 'Top lane: the operation. Lower lanes: how it came out.', tags: ['guide'] }],
  ['agencies', 340, -300, { kind: 'org', title: 'US and Israeli intelligence', summary: 'NSA, CIA and Unit 8200, as reported', tags: ['attribution'] }],
  ['vansabben', 1100, -286, { kind: 'person', shape: 'circle', title: 'Erik van Sabben', summary: 'Dutch engineer, died 2009', tags: ['attribution'] }],
  ['dutch', 1360, -300, { kind: 'claim', status: 'alleged', title: 'An AIVD-recruited engineer carried it into Natanz', tags: ['attribution'],
    sections: [{ id: 's1', type: 'text', title: 'Notes', text: 'Volkskrant reported in 2019 that the Dutch service AIVD helped; its 2024 investigation named van Sabben and said he installed equipment at Natanz. Reports differ on details.' }] }],
  ['volkskrant', 1700, -300, { kind: 'source', title: 'Dutch engineer carried out Iranian nuclear sabotage', publisher: 'de Volkskrant (via DutchNews)', published: '2024-01-08', url: 'https://www.dutchnews.nl/2024/01/dutch-engineer-carried-out-iranian-nuclear-sabotage-vk' }],
  ['natanzimg', 2040, -320, { kind: 'image', title: 'natanz-entrance-2022.jpg', src: '/examples/stuxnet/natanz.jpg', summary: 'Entrance to the Natanz site', date: '2022-08-18', author: 'Parsa 2au, CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Atomanlage_Natanz_(2022).jpg' }],
  ['cascade', 2380, -320, { kind: 'image', title: 'centrifuge-cascade.jpg', src: '/examples/stuxnet/cascade.jpg', summary: 'A US centrifuge cascade, Piketon, Ohio, 1984. Not Natanz.', author: 'US Department of Energy, public domain', url: 'https://commons.wikimedia.org/wiki/File:Gas_centrifuge_cascade.jpg' }],
  ['olympic', 340, 0, { kind: 'claim', status: 'alleged', title: 'Stuxnet was built by the US and Israel under “Olympic Games”', tags: ['attribution'],
    sections: [{ id: 's1', type: 'text', title: 'Notes', text: 'Begun under George W. Bush in 2006 and accelerated by Obama, according to officials quoted anonymously by Sanger. Neither government has confirmed it on the record.' }] }],
  ['dimona', 680, 0, { kind: 'claim', status: 'alleged', title: 'The worm was tested on centrifuges at Dimona', tags: ['attribution'] }],
  ['patients', 1020, 0, { kind: 'org', title: 'Five “patient zero” companies', summary: 'Infected first, 2009–2010', tags: ['delivery'],
    sections: [{ id: 's1', type: 'points', marker: 'number', title: 'Named by Kaspersky', pinned: true, items: [
      { id: 'a', text: 'Foolad Technic Engineering', done: true }, { id: 'b', text: 'Behpajooh', done: true },
      { id: 'c', text: 'Neda Industrial Group', done: true }, { id: 'd', text: 'Control-Gostar Jahed', done: true },
      { id: 'e', text: 'Kala Electric', done: true }] }] }],
  ['airgap', 1360, 0, { kind: 'claim', status: 'question', title: 'How did the worm cross Natanz’s air gap?', tags: ['delivery'],
    sections: [{ id: 's1', type: 'checklist', title: 'Leads', pinned: true, items: [
      { id: 'a', text: 'Infected contractors (Kaspersky)', done: true },
      { id: 'b', text: 'Insider with a USB device or equipment', done: false },
      { id: 'c', text: 'Match infection dates to site access', done: false }] }] }],
  ['natanz', 1700, 0, { kind: 'place', title: 'Natanz Fuel Enrichment Plant', summary: 'Underground halls, Isfahan province', shape: 'card', tags: ['target'] }],
  ['iaea', 2040, 0, { kind: 'event', title: 'IAEA: 11 of 18 cascades in A26 disconnected', date: '2010-02-18', summary: 'Safeguards report on Iran', tags: ['target'] }],
  ['thousand', 2380, 0, { kind: 'claim', status: 'hypothesis', title: 'Stuxnet destroyed about 1,000 IR-1 centrifuges', tags: ['impact'] }],
  ['zetter', 2720, 0, { kind: 'document', title: 'Countdown to Zero Day', author: 'Kim Zetter', publisher: 'Crown', published: '2014-11-11', excerpt: 'The definitive reconstruction of the operation', reference: 'book' }],
  ['nyt2012', 340, 340, { kind: 'source', title: 'Obama Order Sped Up Wave of Cyberattacks Against Iran', publisher: 'The New York Times', author: 'David E. Sanger', published: '2012-06-01', url: 'https://www.nytimes.com/2012/06/01/world/middleeast/obama-ordered-wave-of-cyberattacks-against-iran.html', summary: 'Named the program “Olympic Games”' }],
  ['nyt2011', 680, 340, { kind: 'source', title: 'Israeli Test on Worm Called Crucial in Iran Nuclear Delay', publisher: 'The New York Times', author: 'Broad, Markoff and Sanger', published: '2011-01-15', url: 'https://www.nytimes.com/2011/01/16/world/middleeast/16stuxnet.html' }],
  ['kaspersky', 1020, 360, { kind: 'source', title: 'Stuxnet: Zero Victims', publisher: 'Kaspersky Securelist', published: '2014-11-11', url: 'https://securelist.com/stuxnet-zero-victims/67483/' }],
  ['langner', 1440, 354, { kind: 'person', shape: 'circle', title: 'Ralph Langner', summary: 'ICS researcher, Hamburg' }],
  ['band', 1700, 340, { kind: 'claim', status: 'verified', title: 'It only attacks drives running between 807 and 1,210 Hz', tags: ['technical'],
    sections: [{ id: 's1', type: 'text', title: 'Detail', text: 'Frequency converters made by Vacon (Finland) or Fararo Paya (Tehran). Symantec, November 2010.' }] }],
  ['ahmadinejad', 2040, 340, { kind: 'event', title: 'Ahmadinejad admits software hit “a limited number” of centrifuges', date: '2010-11-29', tags: ['impact'] }],
  ['isis', 2380, 340, { kind: 'source', title: 'Did Stuxnet Take Out 1,000 Centrifuges at Natanz?', publisher: 'Institute for Science and International Security', author: 'Albright, Brannan, Walrond', published: '2010-12-22', url: 'https://isis-online.org/isis-reports/detail/did-stuxnet-take-out-1000-centrifuges-at-the-natanz-enrichment-plant' }],
  ['vba', 340, 640, { kind: 'org', title: 'VirusBlokAda', summary: 'Belarusian antivirus vendor', tags: ['discovery'] }],
  ['found', 680, 640, { kind: 'event', title: 'Worm found on a client’s PCs in Iran', date: '2010-06-17', summary: 'Called Rootkit.TmpHider at first', tags: ['discovery'] }],
  ['dossier', 1020, 640, { kind: 'document', title: 'W32.Stuxnet Dossier v1.4', author: 'Falliere, O Murchu, Chien', publisher: 'Symantec', summary: 'Version 1.4, February 2011', excerpt: 'Fingerprints a specific industrial control system', reference: 'p. 2', url: 'https://www.security.com/threat-intelligence/stuxnet-dossier-espionage' }],
  ['zerodays', 1360, 640, { kind: 'claim', status: 'verified', title: 'It spread with four Windows zero-days and stolen certificates', tags: ['technical'],
    sections: [{ id: 's1', type: 'text', title: 'Detail', text: 'Including the .LNK flaw (MS10-046) and print spooler (MS10-061). Drivers were signed with certificates stolen from Realtek and JMicron.' }] }],
  ['cycle', 1700, 640, { kind: 'claim', status: 'verified', title: 'Sabotage cycle: 1,410 Hz, then 2 Hz, then 1,064 Hz', tags: ['technical'] }],
  ['plc', 2040, 640, { kind: 'image', title: 'siemens-s7-300.jpg', src: '/examples/stuxnet/s7-300.jpg', summary: 'A Siemens S7-300 PLC, the family whose S7-315 Stuxnet reprogrammed', author: 'Ulli1105, CC BY-SA 2.5', url: 'https://commons.wikimedia.org/wiki/File:S7300.JPG' }],
  ['ulasen', 420, 914, { kind: 'person', shape: 'circle', title: 'Sergey Ulasen', summary: 'VirusBlokAda, Minsk' }],
] as [string, number, number, CardData][]).map(([id, x, y, data]) => ({ id, type: 'card', position: { x, y }, data }));

const pos = Object.fromEntries(nodes.map((n) => [n.id, n.position]));
// Connect on the sides that face each other.
const link = (source: string, target: string, label: string): Edge => {
  const dx = pos[target].x - pos[source].x, dy = pos[target].y - pos[source].y;
  const [sourceHandle, targetHandle] = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? ['r', 'l'] : ['l', 'r']) : (dy > 0 ? ['b', 't'] : ['t', 'b']);
  return { id: `${source}-${target}`, source, target, label, sourceHandle, targetHandle };
};

const edges: Edge[] = [
  // Start: two ways in
  link('start', 'olympic', 'the operation'), link('start', 'vba', 'the discovery'),
  // The operation, in order
  link('olympic', 'dimona', 'reportedly tested at'), link('dimona', 'patients', 'then infected'), link('patients', 'airgap', 'raises'),
  link('airgap', 'natanz', 'into'), link('natanz', 'iaea', 'inspected in'), link('iaea', 'thousand', 'supports'), link('thousand', 'zetter', 'told in full in'),
  link('olympic', 'agencies', 'attributed to'), link('vansabben', 'dutch', 'subject of'), link('volkskrant', 'dutch', 'reports'), link('dutch', 'airgap', 'one answer to'),
  link('natanz', 'natanzimg', 'shown in'), link('cascade', 'thousand', 'illustrates'),
  // Evidence for each step
  link('nyt2012', 'olympic', 'reports'), link('nyt2011', 'dimona', 'reports'), link('kaspersky', 'patients', 'identified'),
  link('langner', 'natanz', 'named as target'), link('band', 'natanz', 'matches drives at'), link('ahmadinejad', 'thousand', 'partly confirms'), link('isis', 'thousand', 'argues'),
  // How it came out, in order
  link('ulasen', 'vba', 'employed by'), link('vba', 'found', 'reported'), link('found', 'dossier', 'analysed in'), link('found', 'langner', 'studied by'),
  link('dossier', 'zerodays', 'documents'), link('dossier', 'band', 'documents'), link('band', 'cycle', 'triggers'), link('cycle', 'plc', 'reprograms'),
];

export const stuxnet = (): Omit<Project, 'id' | 'name'> => ({ nodes, edges });
