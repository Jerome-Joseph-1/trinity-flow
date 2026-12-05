'use client';
import { downloadZip } from 'client-zip';
import { unzipSync } from 'fflate';
import { imageSrcs, mapImageSrcsAsync, type CardNode, type Project } from './types';
import type { Repo } from './repo';

// Export format: one folder per project with project.json and its images. Plain files, so it's
// readable without the app and re-importable here or on a self-hosted copy.
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'project';
const extFor = (type: string) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' }[type] ?? 'bin');
// Same-origin download URL for cloud images (no bucket CORS needed); data: and static URLs as-is.
const fetchable = (src: string) => (src.startsWith('/api/images/') ? `${src}${src.includes('?') ? '&' : '?'}raw=1` : src);

type Progress = (done: number, total: number) => void;

/** Zips projects one at a time (each is loaded only while it's being written), so memory stays flat. */
export async function exportProjects(list: { id: string; name: string }[], load: (id: string) => Promise<Project | null>, onProgress?: Progress, filename = 'askedin-flow-export.zip') {
  let done = 0;
  async function* files() {
    yield { name: 'README.txt', input: 'Askedin Flow export\n\nEach folder is one project: project.json plus its images.\nImport it in Askedin Flow under Settings › Import, or on your own copy of the app.\n' };
    for (const item of list) {
      const p = await load(item.id);
      onProgress?.(++done, list.length);
      if (!p) continue; // deleted meanwhile
      const dir = `${slug(p.name)}-${p.id.slice(0, 8)}`;
      const nodes: CardNode[] = [];
      for (const n of p.nodes) {
        // The shown picture keeps its old file name (images/<card>.jpg); more pictures add -2, -3…
        const files: { name: string; input: Blob }[] = [];
        let k = 0;
        const data = await mapImageSrcsAsync(n.data, async (src) => {
          const res = await fetch(fetchable(src));
          if (!res.ok) throw new Error(`Couldn’t download an image in “${p.name}”.`);
          const blob = await res.blob();
          const file = `images/${n.id}${k++ ? `-${k}` : ''}.${extFor(blob.type)}`;
          files.push({ name: `${dir}/${file}`, input: blob });
          return file;
        });
        yield* files;
        nodes.push({ ...n, data });
      }
      const { shared: _, ...rest } = p;
      yield { name: `${dir}/project.json`, input: JSON.stringify({ format: 'askedin-flow/1', ...rest, nodes }, null, 2) };
    }
  }
  const zip = downloadZip(files());
  // Chrome and Edge stream straight to disk, so any size works; other browsers build the file in memory.
  const picker = (window as unknown as { showSaveFilePicker?: (o: object) => Promise<{ createWritable: () => Promise<WritableStream> }> }).showSaveFilePicker;
  if (picker) {
    const handle = await picker({ suggestedName: filename, types: [{ description: 'Zip archive', accept: { 'application/zip': ['.zip'] } }] });
    await zip.body!.pipeTo(await handle.createWritable());
    return;
  }
  const url = URL.createObjectURL(await zip.blob());
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Imports an export zip (or a single project.json). Every project becomes a new copy. */
export async function importFile(file: File, repo: Repo, onProgress?: Progress) {
  const entries: Record<string, Uint8Array> = file.name.endsWith('.json')
    ? { 'project/project.json': new Uint8Array(await file.arrayBuffer()) }
    : unzipSync(new Uint8Array(await file.arrayBuffer()));
  const manifests = Object.keys(entries).filter((k) => k.endsWith('project.json'));
  if (!manifests.length) throw new Error('No projects found in this file.');
  const imported: Project[] = [];
  for (const path of manifests) {
    const dir = path.slice(0, -'project.json'.length);
    const data = JSON.parse(new TextDecoder().decode(entries[path])) as Project;
    if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new Error('This file isn’t an Askedin Flow export.');
    const packed = (src: string) => src.startsWith('images/');
    const total = data.nodes.flatMap((n) => (n.data ? imageSrcs(n.data) : [])).filter(packed).length;
    let done = 0;
    const nodes: CardNode[] = [];
    for (const n of data.nodes) {
      if (!n.data || !imageSrcs(n.data).some(packed)) { nodes.push(n); continue; }
      let skip = false;
      const cardData = await mapImageSrcsAsync(n.data, async (src) => {
        const bytes = packed(src) ? entries[dir + src] : undefined;
        if (!bytes) return src;
        const ext = src.split('.').pop()!;
        const type = ({ jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' } as Record<string, string>)[ext];
        if (!type) { skip = true; return src; } // anything that isn't an allowed image
        const uploaded = await repo.upload(new File([new Uint8Array(bytes)], `image.${ext}`, { type }));
        onProgress?.(++done, total);
        return uploaded;
      });
      if (skip) continue;
      nodes.push({ ...n, data: cardData });
    }
    const project: Project = { id: crypto.randomUUID(), name: data.name || 'Imported project', nodes, edges: data.edges, updatedAt: Date.now() };
    await repo.save(project);
    imported.push(project);
  }
  return imported;
}
