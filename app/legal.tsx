import { SiteFooter, SiteHeader } from './site';

export const LEGAL_UPDATED = '29 November 2026';

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="site">
      <SiteHeader />
      <main className="legal">
        <h1>{title}</h1>
        <p className="muted">Last updated {LEGAL_UPDATED}</p>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
