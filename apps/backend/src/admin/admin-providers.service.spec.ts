import { AdminProvidersService } from './admin-providers.service';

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
