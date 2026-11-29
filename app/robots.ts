import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/plans';

// The app, admin, API and private share links stay out of search results.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: ['/app', '/admin', '/api', '/s/'] }, sitemap: `${SITE.url}/sitemap.xml`, host: SITE.url };
}
