import type { Metadata } from 'next';
import { ViewTransition } from 'react';
import { Analytics } from '@vercel/analytics/next';
import { Inter, Source_Serif_4 } from 'next/font/google';
import '@xyflow/react/dist/style.css';
import 'yet-another-react-lightbox/styles.css';
import 'yet-another-react-lightbox/plugins/captions.css';
import './globals.css';
import { SITE } from '@/lib/plans';
import { THEME_SCRIPT } from './theme';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const serif = Source_Serif_4({ subsets: ['latin'], variable: '--font-serif' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: 'Askedin Flow', template: '%s · Askedin Flow' },
  description: 'An open-source research board for independent researchers.',
  applicationName: 'Askedin Flow',
  openGraph: { type: 'website', siteName: 'Askedin Flow', url: '/' },
  twitter: { card: 'summary_large_image' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${inter.variable} ${serif.variable}`} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head><body><ViewTransition>{children}</ViewTransition><Analytics /></body></html>;
}
