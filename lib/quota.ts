'use client';
import { create } from 'zustand';
import { UPLOAD_TYPES, extOf } from './uploads';

export const SAFE_IMAGE_TYPES = Object.keys(UPLOAD_TYPES);
export const isSafeImage = (f: File) => !!UPLOAD_TYPES[f.type]?.includes(extOf(f.name));

type Quota = {
  used: number | null; limit: number; dialog: boolean; billing?: boolean; unlimited?: boolean;
  plan?: 'free' | 'pro'; source?: 'subscription' | 'grant'; status?: string; periodEnd?: string | null; cancelAtPeriodEnd?: boolean; graceEnds?: string | null;
};
export const useQuota = create<Quota>(() => ({ used: null, limit: 500 * 1024 * 1024, dialog: false }));

export const refreshUsage = () => fetch('/api/usage').then((r) => (r.ok ? r.json() : null)).then((u) => u && useQuota.setState(u)).catch(() => {});
export const isFull = () => { const { used, limit } = useQuota.getState(); return used !== null && used >= limit; };
/** Returns true (and shows the dialog) when the account is out of space. */
export const blockIfFull = () => { if (!isFull()) return false; useQuota.setState({ dialog: true }); return true; };
export const mb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(b >= 10 * 1024 ** 3 ? 0 : 1)} GB`
  : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${b < 10485760 ? (b / 1048576).toFixed(1) : Math.round(b / 1048576)} MB`);
