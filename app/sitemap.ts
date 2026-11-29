import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/plans';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/pricing', '/terms', '/privacy', '/refund-policy'].map((path) => ({
    url: `${SITE.url}${path}`, changeFrequency: 'monthly', priority: path === '' ? 1 : path === '/pricing' ? 0.8 : 0.3,
  }));
}
