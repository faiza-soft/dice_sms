import { PrismaClient } from '@prisma/client';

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
  ];

  for (const svc of services) {
    const service = await prisma.service.upsert({
      where: { code: svc.code },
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

  console.log(`Seeded ${services.length} services against provider "${mockProvider.providerName}".`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
