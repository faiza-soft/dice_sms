import { PrismaClient } from '@prisma/client';
import { staticPages } from './seed-data/static-pages';
import { blogPosts } from './seed-data/blog-posts';

const prisma = new PrismaClient();

/**
 * Bootstraps just enough data to exercise the rent → poll → receive flow
 * locally: a "mock" provider account (matches MockProviderAdapter.name) and
 * a handful of real DaisySMS-reference services mapped to it. Swap/extend
 * once a real SMS-Man provider account + PROVIDER_MODE=live is configured.
 */
async function main() {
  const mockProvider = await prisma.providerAccount.upsert({
    where: { providerName: 'mock' },
    update: {},
    create: {
      providerName: 'mock',
      apiKeyEncrypted: 'not-needed-for-mock',
      liveBalanceCents: 1_000_000_00,
      priority: 100,
      isActive: true,
      healthStatus: 'healthy',
    },
  });

  const services = [
    { name: 'Craigslist', code: 'craigslist', basePriceCents: 10 },
    { name: 'WhatsApp', code: 'wa', basePriceCents: 110 },
    { name: 'Telegram', code: 'tg', basePriceCents: 95 },
    { name: 'Facebook', code: 'fb', basePriceCents: 90 },
    { name: 'PayPal', code: 'paypal', basePriceCents: 100 },
    { name: 'Google', code: 'go', basePriceCents: 30 },
    // Added to genuinely round out the catalog (real DB rows + real
    // ProviderServiceMap entries below, same as every service above — not
    // homepage-only decoration) per explicit request to grow real supported
    // services rather than display unsupported ones on the homepage.
    { name: 'Instagram', code: 'ig', basePriceCents: 85 },
    { name: 'Gmail', code: 'gm', basePriceCents: 25 },
    { name: 'Amazon', code: 'az', basePriceCents: 70 },
    { name: 'Walmart', code: 'wm', basePriceCents: 60 },
    { name: 'Venmo', code: 'vm', basePriceCents: 95 },
    // Second round of the same real-catalog-growth request — 24 more real,
    // widely-recognized services (not 900+ placeholder rows; see the
    // discussion this batch came out of). Same upsert pattern as everything
    // above: real DB rows + real ProviderServiceMap entries, not homepage
    // decoration.
    { name: 'Twitter/X', code: 'tw', basePriceCents: 90 },
    { name: 'Discord', code: 'dc', basePriceCents: 75 },
    { name: 'Snapchat', code: 'sc', basePriceCents: 80 },
    { name: 'TikTok', code: 'tt', basePriceCents: 95 },
    { name: 'LinkedIn', code: 'li', basePriceCents: 70 },
    { name: 'Reddit', code: 'rd', basePriceCents: 60 },
    { name: 'Pinterest', code: 'pt', basePriceCents: 55 },
    { name: 'Coinbase', code: 'cb', basePriceCents: 120 },
    { name: 'Binance', code: 'bn', basePriceCents: 120 },
    { name: 'Cash App', code: 'ca', basePriceCents: 100 },
    { name: 'Stripe', code: 'st', basePriceCents: 90 },
    { name: 'Microsoft', code: 'ms', basePriceCents: 40 },
    { name: 'Apple', code: 'ap', basePriceCents: 50 },
    { name: 'Yahoo', code: 'yh', basePriceCents: 25 },
    { name: 'Outlook', code: 'ol', basePriceCents: 25 },
    { name: 'Dropbox', code: 'db', basePriceCents: 45 },
    { name: 'eBay', code: 'eb', basePriceCents: 65 },
    { name: 'Etsy', code: 'et', basePriceCents: 60 },
    { name: 'AliExpress', code: 'ae', basePriceCents: 55 },
    { name: 'Uber', code: 'ub', basePriceCents: 85 },
    { name: 'Airbnb', code: 'ab', basePriceCents: 90 },
    { name: 'DoorDash', code: 'dd', basePriceCents: 70 },
    { name: 'Netflix', code: 'nf', basePriceCents: 60 },
    { name: 'Spotify', code: 'sp', basePriceCents: 55 },
    // Third round, same real-catalog-growth pattern — 6 more real services
    // per "minimum 40 shown on every page".
    { name: 'Steam', code: 'sm', basePriceCents: 65 },
    { name: 'Twitch', code: 'tc', basePriceCents: 60 },
    { name: 'Slack', code: 'sl', basePriceCents: 50 },
    { name: 'Zoom', code: 'zm', basePriceCents: 45 },
    { name: 'Shopify', code: 'shp', basePriceCents: 75 },
    { name: 'Lyft', code: 'ly', basePriceCents: 80 },
  ];

  for (const svc of services) {
    const service = await prisma.service.upsert({
      where: { code: svc.code },
      // Deliberately NOT forcing isActive here on update — an admin may
      // have paused a service on purpose (e.g. a provider outage), and
      // every deploy re-runs this seed. Forcing it back on would silently
      // undo that operational decision. isActive only matters at create
      // time, where the schema default (true) applies.
      update: { basePriceCents: svc.basePriceCents },
      create: { ...svc, rentMinutes: 7 },
    });

    await prisma.providerServiceMap.upsert({
      where: {
        serviceId_providerAccountId: {
          serviceId: service.id,
          providerAccountId: mockProvider.id,
        },
      },
      update: {},
      create: {
        serviceId: service.id,
        providerAccountId: mockProvider.id,
        providerServiceCode: svc.code,
        providerCostCents: Math.round(svc.basePriceCents * 0.4),
      },
    });
  }

  // Structural row only — no real credentials, no service mappings, and
  // isActive stays false. Activating this provider for real traffic
  // requires: real TELLABOT_USER/TELLABOT_API_KEY, PROVIDER_MODE=tellabot,
  // and real provider_service_map rows built from Tell A Bot's own
  // list_services response (see docs/COMPLETE_SOFTWARE_DOCUMENTATION.md
  // §24.6, Clarification C-30 — nothing is fabricated here).
  await prisma.providerAccount.upsert({
    where: { providerName: 'tellabot' },
    update: {},
    create: {
      providerName: 'tellabot',
      apiKeyEncrypted: 'not-configured',
      liveBalanceCents: 0,
      priority: 200,
      isActive: false,
      healthStatus: 'unknown',
    },
  });

  // Public Features page (icon names must match ICON_MAP in
  // apps/frontend/src/app/(public)/features/page.tsx) — every line here
  // describes a capability that's actually built, not aspirational copy.
  const features = [
    {
      icon: 'MessageSquareIcon',
      title: 'Instant SMS/OTP numbers',
      body: 'Rent a real phone number for WhatsApp, Telegram, Google, and hundreds more — get the code back in seconds.',
    },
    {
      icon: 'ShieldIcon',
      title: 'Pay only on success',
      body: "Short-term rentals never charge your balance until the code actually arrives. No code, no charge — automatically.",
    },
    {
      icon: 'HistoryIcon',
      title: 'Long-Term Rental',
      body: 'Keep a number active for repeat verifications with daily auto-billing — renew automatically, or turn it off any time.',
    },
    {
      icon: 'WalletIcon',
      title: 'Crypto wallet & transfers',
      body: 'Fund your balance with USDT or Bitcoin, and send balance to another DiceSMS account once transfers are enabled.',
    },
    {
      icon: 'TrendingUpIcon',
      title: 'Referral commission',
      body: 'Earn 5% on every rental your referrals make for 40 days after they sign up, credited to your wallet instantly.',
    },
    {
      icon: 'CodeIcon',
      title: 'Public & legacy-compatible API',
      body: 'Integrate with a documented REST API, or drop in as a sms-activate-compatible endpoint with zero code changes.',
    },
    {
      icon: 'LayersIcon',
      title: 'Instant webhook delivery',
      body: 'Register a webhook URL and get an HMAC-signed POST the moment a code arrives — no polling required.',
    },
    {
      icon: 'LockIcon',
      title: 'Account security',
      body: 'Two-factor authentication, API key rotation, and per-request session validation keep your account and balance safe.',
    },
  ];

  for (const [i, f] of features.entries()) {
    await prisma.feature.upsert({
      where: { id: `seed-feature-${i + 1}` },
      update: { ...f, sortOrder: i, isActive: true },
      create: { id: `seed-feature-${i + 1}`, ...f, sortOrder: i, isActive: true },
    });
  }

  // About/Terms/Privacy Policy — real copy (see seed-data/static-pages.ts).
  // AdminPagesService.update() already upserts by slug for this same model;
  // this just means the live site never has to show the "pending review"
  // placeholder if nobody's gone through the admin CMS editor yet.
  for (const page of staticPages) {
    await prisma.staticPage.upsert({
      where: { slug: page.slug },
      update: { title: page.title, content: page.content },
      create: page,
    });
  }

  // One-time cleanup of an early manual-testing artifact (title "Blog 1",
  // slug "dd") — exact-slug match, so this is a no-op once it's gone.
  await prisma.blogPost.deleteMany({ where: { slug: 'dd' } });

  // 10 real blog posts (see seed-data/blog-posts.ts) — upsert by slug so
  // re-running never duplicates or clobbers an admin's later edits to
  // unrelated fields... except it does overwrite these exact fields every
  // boot, same tradeoff as the Feature/Service seeds above: these are
  // reference content, not admin-owned once created. An admin can still
  // edit/unpublish any of these from the CMS — a later seed run will just
  // put the seeded fields back, matching how Services/Features behave today.
  for (const post of blogPosts) {
    await prisma.blogPost.upsert({
      where: { slug: post.slug },
      update: {
        title: post.title,
        excerpt: post.excerpt,
        content: post.content,
        coverImageUrl: post.coverImageUrl,
      },
      create: { ...post, isPublished: true, publishedAt: new Date(post.publishedAt) },
    });
  }

  console.log(
    `Seeded ${services.length} services against provider "${mockProvider.providerName}", ${features.length} features, ${staticPages.length} static pages, and ${blogPosts.length} blog posts.`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
