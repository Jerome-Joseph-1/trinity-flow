// Notes are stored as Markdown. These helpers need no editor, so the board can use them cheaply.

const isRule = (l: string) => /^([-*_])\1{2,}$/.test(l.replace(/\s/g, ''));
const MARKER = /^\s*(#{1,6}\s+|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+|>\s?)/;

/** Plain lines for a card: the title and body text, without Markdown syntax or sub-headings. */
export function notePlain(md = '') {
  return md.split('\n')
    .filter((l) => !isRule(l) && !/^\s*#{2,6}\s/.test(l))
    .map((l) => l.replace(MARKER, '').replace(/\[([^\]\n]{0,500})\]\([^)\s]{0,2000}\)/g, '$1').replace(/(\*\*|__|\*|_|~~|`)/g, '').trim())
    .filter(Boolean)
    .join('\n');
}

export const wordCount = (md = '') => notePlain(md).split(/\s+/).filter(Boolean).length;
