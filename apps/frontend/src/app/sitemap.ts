import type { MetadataRoute } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://dicesms.com';

const PUBLIC_ROUTES = [
  '',
  '/features',
  '/pricing',
  '/api',
  '/about',
  '/contact',
  '/faq',
  '/referral',
  '/status',
  '/terms',
  '/privacy-policy',
  '/login',
  '/signup',
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_ROUTES.map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified: new Date(),
    changeFrequency: path === '' ? 'daily' : 'weekly',
    priority: path === '' ? 1 : 0.6,
  }));
}
