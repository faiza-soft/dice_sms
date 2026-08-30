import type { MetadataRoute } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://dicesms.com';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/dashboard', '/wallet', '/rentals', '/history', '/payments', '/referrals', '/news', '/services', '/profile', '/admin', '/api'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
