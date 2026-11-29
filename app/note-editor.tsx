'use client';
// The note editor: a Markdown document inside a card, edited in a wide dialog. Loaded only when a note is shown.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import { EditorContent, ReactRenderer, useEditor, type Editor, type JSONContent } from '@tiptap/react';
import { Extension, type Range } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import Suggestion, { exitSuggestion, SuggestionPluginKey, type SuggestionKeyDownProps, type SuggestionProps } from '@tiptap/suggestion';
import DragHandle from '@tiptap/extension-drag-handle-react';
import { ChevronRight, FileText, GripVertical, Heading1, Heading2, Heading3, List, ListChecks, ListOrdered, Minus, Pilcrow, Plus, Quote, X } from 'lucide-react';

const base = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, codeBlock: false, link: { openOnClick: false, autolink: true } }),
  TaskList, TaskItem.configure({ nested: true }), Markdown,
];

// ── Blocks for the "/" menu ────────────────────────────────────────────────────
type Block = { label: string; group: string; hint?: string; icon: typeof Pilcrow; keys: string; run: (e: Editor) => void };
const BLOCKS: Block[] = [
  { label: 'Text', group: 'Basic', icon: Pilcrow, keys: 'text paragraph', run: (e) => e.chain().focus().setParagraph().run() },
  { label: 'Heading 1', group: 'Basic', hint: '#', icon: Heading1, keys: 'h1 title heading', run: (e) => e.chain().focus().setHeading({ level: 1 }).run() },
  { label: 'Heading 2', group: 'Basic', hint: '##', icon: Heading2, keys: 'h2 heading subtitle', run: (e) => e.chain().focus().setHeading({ level: 2 }).run() },
  { label: 'Heading 3', group: 'Basic', hint: '###', icon: Heading3, keys: 'h3 heading', run: (e) => e.chain().focus().setHeading({ level: 3 }).run() },
  { label: 'Checklist', group: 'Lists', hint: '[ ]', icon: ListChecks, keys: 'todo task checkbox checklist', run: (e) => e.chain().focus().toggleTaskList().run() },
  { label: 'Bulleted list', group: 'Lists', hint: '-', icon: List, keys: 'bullet unordered list', run: (e) => e.chain().focus().toggleBulletList().run() },
  { label: 'Numbered list', group: 'Lists', hint: '1.', icon: ListOrdered, keys: 'numbered ordered list', run: (e) => e.chain().focus().toggleOrderedList().run() },
  { label: 'Quote', group: 'Other', hint: '>', icon: Quote, keys: 'quote blockquote', run: (e) => e.chain().focus().toggleBlockquote().run() },
  { label: 'Divider', group: 'Other', hint: '---', icon: Minus, keys: 'divider line horizontal rule hr', run: (e) => e.chain().focus().setHorizontalRule().run() },
];

type MenuHandle = { onKeyDown: (p: SuggestionKeyDownProps) => boolean };
type MenuProps = { items: Block[]; command: (b: Block) => void; rect: DOMRect | null };

const SlashMenu = forwardRef<MenuHandle, MenuProps>(function SlashMenu({ items, command, rect }, ref) {
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => setActive(0), [items]);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [active]);
  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }) => {
      if (event.key === 'ArrowDown') { setActive((a) => (a + 1) % Math.max(items.length, 1)); return true; }
      if (event.key === 'ArrowUp') { setActive((a) => (a - 1 + items.length) % Math.max(items.length, 1)); return true; }
      if (event.key === 'Enter' || event.key === 'Tab') { if (items[active]) command(items[active]); return true; }
      return false;
    },
  }));
  if (!rect) return null;
  // Open below the caret, or above it when there isn't room.
  const below = rect.bottom + 340 < window.innerHeight;
  const style: React.CSSProperties = { left: Math.min(rect.left, window.innerWidth - 316), ...(below ? { top: rect.bottom + 6 } : { bottom: window.innerHeight - rect.top + 6 }) };
  return (
    <div className="slash" style={style} role="listbox" tabIndex={-1} aria-label="Insert a block" ref={list} onMouseDown={(e) => e.preventDefault()}>
      {items.length === 0 && <div className="slash-empty">No matches</div>}
      {items.map((b, i) => (
        <div key={b.label}>
          {(i === 0 || items[i - 1].group !== b.group) && <div className="slash-g">{b.group}</div>}
          <button type="button" role="option" aria-selected={i === active} className={`slash-it${i === active ? ' on' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => command(b)}>
            <span className="slash-ico"><b.icon size={16} /></span>{b.label}{b.hint && <kbd>{b.hint}</kbd>}
          </button>
        </div>
      ))}
    </div>
  );
});

/** "/" opens the block menu (also opened by the + buttons, which type a "/"). */
const SlashCommand = (menuOpen: { current: boolean }) => Extension.create({
  name: 'slashCommand',
  addProseMirrorPlugins() {
    return [Suggestion<Block, Block>({
      editor: this.editor,
      char: '/',
      items: ({ query }) => { const q = query.toLowerCase().trim(); return BLOCKS.filter((b) => !q || b.label.toLowerCase().includes(q) || b.keys.includes(q)); },
      command: ({ editor, range, props }: { editor: Editor; range: Range; props: Block }) => { editor.chain().focus().deleteRange(range).run(); props.run(editor); },
      render: () => {
        let r: ReactRenderer<MenuHandle, MenuProps> | null = null;
        const propsOf = (p: SuggestionProps<Block, Block>): MenuProps => ({ items: p.items, command: p.command, rect: p.clientRect?.() ?? null });
        return {
          onStart: (p) => { menuOpen.current = true; r = new ReactRenderer(SlashMenu, { props: propsOf(p), editor: p.editor });
            // Inside the dialog: the dialog blocks scrolling everywhere outside itself.
            (p.editor.view.dom.closest('.note-dlg') ?? document.body).appendChild(r.element); },
          onUpdate: (p) => r?.updateProps(propsOf(p)),
          onKeyDown: (p) => (p.event.key === 'Escape' ? (r?.destroy(), r?.element.remove(), r = null, menuOpen.current = false, true) : r?.ref?.onKeyDown(p) ?? false),
          onExit: () => { menuOpen.current = false; r?.destroy(); r?.element.remove(); r = null; },
        };
      },
    })];
  },
});

// ── Template ───────────────────────────────────────────────────────────────────
const P = { type: 'paragraph' };
const h2 = (text: string) => ({ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text }] });
const bullets = { type: 'bulletList', content: [{ type: 'listItem', content: [P] }] };
const tasks = { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: false }, content: [P] }] };
const TEMPLATE: JSONContent = { type: 'doc', content: [
  { type: 'heading', attrs: { level: 1 } },
  h2('Summary'), P, h2('Key facts'), bullets, h2('Sources'), bullets, h2('Open questions'), tasks, h2('Next steps'), tasks,
] };
const HINTS: Record<string, string> = {
  Summary: 'What this card is about, in two or three sentences.',
  'Key facts': 'A fact, and where it comes from',
  Sources: 'Who or what backs this up',
  'Open questions': 'Something still to find out',
  'Next steps': 'Who to call, what to request',
};

/** The heading directly above the top-level block containing `pos`, if there is one. */
function headingBefore(doc: PMNode, pos: number) {
  let prev: PMNode | null = null, found = '';
  doc.forEach((child, offset) => {
    if (pos >= offset && pos < offset + child.nodeSize && prev?.type.name === 'heading') found = prev.textContent;
    prev = child;
  });
  return found;
}

/** Drops empty lines, empty list items, and headings with nothing under them (the unused parts of the template). */
function tidy(doc: JSONContent): JSONContent[] {
  const empty = (n: JSONContent): boolean => n.type === 'horizontalRule' ? false : n.type === 'text' ? !n.text?.trim() : !(n.content ?? []).some((c) => !empty(c));
  const blocks = (doc.content ?? []).flatMap((n): JSONContent[] => {
    if (n.type === 'heading' || n.type === 'horizontalRule') return [n];
    if (n.type === 'bulletList' || n.type === 'orderedList' || n.type === 'taskList') {
      const items = (n.content ?? []).filter((i) => !empty(i));
      return items.length ? [{ ...n, content: items }] : [];
    }
    return empty(n) ? [] : [n];
  });
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i];
    if (b.type !== 'heading') continue;
    if (i === 0 && b.attrs?.level === 1) { if (empty(b)) blocks.splice(i, 1); continue; } // the title stays if it has text
    const next = blocks[i + 1];
    const hasContent = !!next && !(next.type === 'heading' && next.attrs?.level <= b.attrs?.level);
    if (empty(b) || !hasContent) blocks.splice(i, 1);
  }
  return blocks;
}

// ── Components ─────────────────────────────────────────────────────────────────
/** Read-only rendering of a note, for the inspector preview. */
export function NotePreviewBody({ text }: { text: string }) {
  const editor = useEditor({ extensions: base, editable: false, immediatelyRender: false, content: text, contentType: 'markdown' });
  useEffect(() => { if (editor && editor.getMarkdown() !== text) editor.commands.setContent(text, { contentType: 'markdown' }); }, [editor, text]);
  return <EditorContent editor={editor} className="note note-sm" />;
}

type DialogProps = { text: string; readOnly?: boolean; cardTitle: string; sectionTitle: string; onChange: (text: string) => void; onClose: () => void };

export function NoteDialog({ text, readOnly, cardTitle, sectionTitle, onChange, onClose }: DialogProps) {
  const menuOpen = useRef(false);
  const hovered = useRef<{ node: PMNode; pos: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const editor = useEditor({
    immediatelyRender: false,
    editable: !readOnly,
    autofocus: readOnly ? false : text.trim() ? 'end' : 'start',
    extensions: [
      ...base,
      Placeholder.configure({
        showOnlyCurrent: false,
        includeChildren: true,
        placeholder: ({ editor: e, node, pos, hasAnchor }) => {
          if (node.type.name === 'heading') return pos === 0 && node.attrs.level === 1 ? 'Untitled' : 'Heading';
          if (node.type.name !== 'paragraph') return '';
          return HINTS[headingBefore(e.state.doc, pos)] ?? (hasAnchor ? 'Type / to insert a block' : '');
        },
      }),
      SlashCommand(menuOpen),
    ],
    ...(text.trim() ? { content: text, contentType: 'markdown' as const } : { content: TEMPLATE }),
    // Keep the card up to date while typing, so nothing is lost if the tab closes.
    onUpdate: ({ editor: e }) => { clearTimeout(timer.current); timer.current = setTimeout(() => onChange(e.getMarkdown()), 600); },
  });

  function close() {
    clearTimeout(timer.current);
    if (editor && !readOnly) {
      const blocks = tidy(editor.getJSON());
      onChange(blocks.length ? editor.markdown!.serialize({ type: 'doc', content: blocks }) : '');
    }
    onClose();
  }

  /** Adds an empty line after a block (or the caret's block) and opens the "/" menu there. */
  function insertBlock(at?: { node: PMNode; pos: number } | null) {
    if (!editor) return;
    const { $from } = editor.state.selection;
    const top = at ?? ($from.depth ? { node: $from.node(1), pos: $from.before(1) } : null);
    if (top && top.node.type.name === 'paragraph' && !top.node.textContent) {
      editor.chain().focus().setTextSelection(top.pos + 1).insertContent('/').run();
      return;
    }
    const after = top ? top.pos + top.node.nodeSize : editor.state.doc.content.size;
    editor.chain().focus().insertContentAt(after, { type: 'paragraph', content: [{ type: 'text', text: '/' }] }).setTextSelection(after + 2).run();
  }

  return (
    <Dialog.Root open onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="note-dlg" aria-describedby={undefined}
          onEscapeKeyDown={(e) => { if (menuOpen.current && editor) { e.preventDefault(); exitSuggestion(editor.view, SuggestionPluginKey); } }}>
          <div className="note-h">
            <Dialog.Title className="crumb"><FileText size={16} /><b className="ell">{cardTitle || 'Untitled card'}</b><ChevronRight size={16} /><span>{sectionTitle}</span></Dialog.Title>
            <div className="push" />
            {!readOnly && <button className="ib" aria-label="Insert a block" title="Insert  /" onClick={() => insertBlock()}><Plus size={18} /></button>}
            <Dialog.Close asChild><button className="ib" aria-label="Close" title="Close  Esc"><X size={18} /></button></Dialog.Close>
          </div>
          <div className="note-b">
            {editor && !readOnly && (
              <DragHandle editor={editor} className="note-gut" onNodeChange={({ node, pos }) => { hovered.current = node ? { node, pos } : null; }}>
                <button type="button" aria-label="Add a block below" title="Add below" onClick={() => insertBlock(hovered.current)}><Plus size={16} /></button>
                <span className="grip" title="Drag to move" aria-hidden="true"><GripVertical size={16} /></span>
              </DragHandle>
            )}
            <EditorContent editor={editor} className="note" />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
