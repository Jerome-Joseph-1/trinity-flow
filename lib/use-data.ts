'use client';
import { useEffect, useRef, useState } from 'react';
import { browserRepo, cloudRepo } from './repo';
import { EXAMPLES, makeProject } from './templates';
import { summaryOf, type ProjectSummary } from './preview';
import type { Desk, Project } from './types';

export type User = { name: string; email: string; image?: string | null; local?: boolean } | null;

/** Desk, the first page of project summaries and the examples for the current storage mode. First run seeds the examples. */
export function useData(user: User) {
  const repo = user ? cloudRepo : browserRepo;
  const [desk, setDesk] = useState<Desk | null | undefined>(undefined);
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [examples, setExamples] = useState<ProjectSummary[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const once = useRef(false);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    void (async () => {
      try {
        let d = await repo.getDesk();
        // First sign-in brings the browser's desk along, but the account still needs its own examples.
        if (!d && user) { const local = await browserRepo.getDesk(); if (local) d = { ...local, seeded: [] }; }
        const [mine, ex] = await Promise.all([repo.list(), repo.list({ examples: true })]);
        let exampleList = ex.items;
        // Add any example this desk hasn't received yet (new examples reach existing desks once).
        const have = new Set([...(Array.isArray(d?.seeded) ? d.seeded : []), ...exampleList.map((p) => p.name)]);
        const missing = EXAMPLES.filter(([name]) => !have.has(name));
        if (missing.length) {
          const made = missing.map(([name]) => makeProject(name, name, true));
          await Promise.all(made.map((p) => repo.save(p)));
          exampleList = [...exampleList, ...made.map(summaryOf)];
        }
        if (d && (missing.length || !Array.isArray(d.seeded))) { d = { ...d, seeded: EXAMPLES.map(([n]) => n) }; await repo.saveDesk(d); }
        const order = EXAMPLES.map(([n]) => n as string);
        setExamples(exampleList.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)));
        setProjects(mine.items); setNext(mine.next); setTotal(mine.total ?? mine.items.length);
        setDesk(d);
      } catch (e) { setError((e as Error).message); }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadMore() {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    try { const page = await repo.list({ cursor: next }); setProjects((ps) => [...(ps ?? []), ...page.items.filter((p) => !ps?.some((x) => x.id === p.id))]); setNext(page.next); }
    catch (e) { setError((e as Error).message); }
    setLoadingMore(false);
  }

  /** Keeps the loaded lists in step after a save, create or delete elsewhere on the page. */
  const upsert = (p: Project | ProjectSummary) => {
    const s = 'nodes' in p ? summaryOf(p) : p;
    const apply = (ps: ProjectSummary[] | null) => ps && (ps.some((x) => x.id === s.id) ? ps.map((x) => (x.id === s.id ? { ...s, shared: 'shared' in p ? p.shared : x.shared } : x)) : [s, ...ps]);
    if (s.example) { setExamples(apply); return; }
    if (projects && !projects.some((x) => x.id === s.id)) setTotal((t) => t + 1);
    setProjects(apply);
  };
  const drop = (id: string) => {
    if (projects?.some((x) => x.id === id)) setTotal((t) => t - 1);
    setProjects((ps) => ps?.filter((x) => x.id !== id) ?? null);
    setExamples((ps) => ps?.filter((x) => x.id !== id) ?? null);
  };

  const saveDesk = async (d: Desk) => { const nd = { ...d, seeded: EXAMPLES.map(([n]) => n) }; setDesk(nd); await repo.saveDesk(nd); };
  return { repo, desk, saveDesk, projects, examples, total, next, loadMore, loadingMore, upsert, drop, error };
}
