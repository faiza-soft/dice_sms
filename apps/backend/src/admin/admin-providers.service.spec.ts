import { AdminProvidersService } from './admin-providers.service';
import { invalidateProviderCredentialsCache } from '../provider/adapters/base-http-provider.adapter';

jest.mock('../provider/adapters/base-http-provider.adapter', () => ({
  ...jest.requireActual('../provider/adapters/base-http-provider.adapter'),
  invalidateProviderCredentialsCache: jest.fn(),
}));

describe('AdminProvidersService — update()', () => {
  let prisma: {
    providerAccount: { update: jest.Mock };
  };
  let audit: { log: jest.Mock };
  let providerCostSync: { reevaluateServicesForProvider: jest.Mock };
  let svc: AdminProvidersService;

  const row = {
    id: 'p1',
    providerName: 'durian-rcs',
    label: 'Main',
    liveBalanceCents: null,
    isActive: true,
    healthStatus: null,
    createdAt: new Date(),
    apiKeyEncrypted: 'enc',
  };

  beforeEach(() => {
    prisma = { providerAccount: { update: jest.fn().mockResolvedValue(row) } };
    audit = { log: jest.fn().mockResolvedValue(undefined) };
    providerCostSync = {
      reevaluateServicesForProvider: jest
        .fn()
        .mockResolvedValue({ paused: 0, resumed: 0 }),
    };
    svc = new AdminProvidersService(
      prisma as never,
      {} as never,
      audit as never,
      {} as never,
      providerCostSync as never,
    );
  });

  it('re-evaluates every service mapped to the provider when isActive changes', async () => {
    await svc.update('admin-1', 'p1', { isActive: false });

    expect(providerCostSync.reevaluateServicesForProvider).toHaveBeenCalledWith(
      'p1',
    );
  });

  it('does not re-evaluate services when isActive is not part of the update', async () => {
    await svc.update('admin-1', 'p1', { label: 'Renamed' });

    expect(
      providerCostSync.reevaluateServicesForProvider,
    ).not.toHaveBeenCalled();
  });

  it('still returns the updated provider even if re-evaluating its services fails', async () => {
    providerCostSync.reevaluateServicesForProvider.mockRejectedValue(
      new Error('db down'),
    );

    const result = await svc.update('admin-1', 'p1', { isActive: false });

    // The Active toggle itself already committed — a housekeeping failure
    // on top of it must not turn into a 500 for the admin.
    expect(result).toMatchObject({ id: 'p1' });
  });
});

describe('AdminProvidersService — update() credential cache invalidation', () => {
  let prisma: { providerAccount: { update: jest.Mock } };
  let svc: AdminProvidersService;
  const row = { id: 'p1', apiKeyEncrypted: 'enc' };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma = { providerAccount: { update: jest.fn().mockResolvedValue(row) } };
    const audit = { log: jest.fn().mockResolvedValue(undefined) };
    const config = { get: jest.fn().mockReturnValue('dev-key') };
    svc = new AdminProvidersService(
      prisma as never,
      config as never,
      audit as never,
      {} as never,
      {} as never,
    );
  });

  it('invalidates the cache when apiKey changes', async () => {
    await svc.update('admin-1', 'p1', { apiKey: 'new-key' });

    expect(invalidateProviderCredentialsCache).toHaveBeenCalledWith('p1');
  });

  it('invalidates the cache when apiUsername changes', async () => {
    await svc.update('admin-1', 'p1', { apiUsername: 'new-user' });

    expect(invalidateProviderCredentialsCache).toHaveBeenCalledWith('p1');
  });

  it('does not touch the cache for an unrelated field like label', async () => {
    await svc.update('admin-1', 'p1', { label: 'Renamed' });

    expect(invalidateProviderCredentialsCache).not.toHaveBeenCalled();
  });
});

describe('AdminProvidersService — getCatalog()', () => {
  let prisma: {
    providerAccount: { findUnique: jest.Mock };
    providerServiceMap: { findMany: jest.Mock };
  };
  let providerRouter: { getByProviderName: jest.Mock };
  let svc: AdminProvidersService;

  const account = {
    id: 'p1',
    providerName: 'tellabot',
    label: 'Tell A Bot',
  };

  const catalogEntries = [
    {
      providerServiceCode: 'facebook',
      shortTermAvailable: 260,
      wholesaleCostCents: 40,
    },
    {
      providerServiceCode: 'whatsapp',
      shortTermAvailable: 500,
      wholesaleCostCents: 45,
    },
  ];

  beforeEach(() => {
    prisma = {
      providerAccount: { findUnique: jest.fn().mockResolvedValue(account) },
      providerServiceMap: { findMany: jest.fn().mockResolvedValue([]) },
    };
    providerRouter = { getByProviderName: jest.fn() };
    svc = new AdminProvidersService(
      prisma as never,
      {} as never,
      {} as never,
      providerRouter as never,
      {} as never,
    );
  });

  it('drops catalog entries this provider already has a mapping for', async () => {
    providerRouter.getByProviderName.mockReturnValue({
      isCatalogLive: jest.fn().mockResolvedValue(true),
      getServiceCatalog: jest.fn().mockResolvedValue(catalogEntries),
    });
    prisma.providerServiceMap.findMany.mockResolvedValue([
      { providerServiceCode: 'facebook' },
    ]);

    const result = await svc.getCatalog('p1');

    expect(result).toEqual({
      isDemo: false,
      entries: [catalogEntries[1]],
    });
    expect(prisma.providerServiceMap.findMany).toHaveBeenCalledWith({
      where: { providerAccountId: 'p1' },
      select: { providerServiceCode: true },
    });
  });

  it('returns every entry unfiltered when none are mapped yet', async () => {
    providerRouter.getByProviderName.mockReturnValue({
      isCatalogLive: jest.fn().mockResolvedValue(true),
      getServiceCatalog: jest.fn().mockResolvedValue(catalogEntries),
    });

    const result = await svc.getCatalog('p1');

    expect(result).toEqual({ isDemo: false, entries: catalogEntries });
  });

  it('does not filter demo data (no real mappings apply to sample entries)', async () => {
    providerRouter.getByProviderName.mockReturnValue({
      isCatalogLive: jest.fn().mockResolvedValue(false),
      getServiceCatalog: jest.fn().mockResolvedValue(catalogEntries),
    });
    prisma.providerServiceMap.findMany.mockResolvedValue([
      { providerServiceCode: 'facebook' },
    ]);

    const result = await svc.getCatalog('p1');

    expect(result.isDemo).toBe(true);
    expect(prisma.providerServiceMap.findMany).not.toHaveBeenCalled();
  });
});
