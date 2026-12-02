'use client';
import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';

// The theme lives on <html data-theme>; a tiny script in the layout sets it before first paint, so there's no flash.
export const THEME_SCRIPT = `try{var t=localStorage.getItem('theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.theme=t}catch(e){}`;

const listeners = new Set<() => void>();
const read = () => document.documentElement.dataset.theme === 'dark';
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, read, () => false);
  const flip = () => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch { /* private mode: still switches for this visit */ }
    listeners.forEach((fn) => fn());
  };
  return (
    <button className="ib theme-btn" onClick={flip} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
