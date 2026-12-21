import {
  ProviderBalanceMonitorService,
  LOW_BALANCE_THRESHOLD_CENTS,
} from './provider-balance-monitor.service';

describe('ProviderBalanceMonitorService', () => {
  let prisma: {
    providerAccount: { update: jest.Mock };
    siteSetting: { findUnique: jest.Mock };
  };
  let router: { getAvailable: jest.Mock };
  let pricing: { notifyAdmins: jest.Mock };
  let costSync: { reevaluateServicesForProvider: jest.Mock };
  let svc: ProviderBalanceMonitorService;

  beforeEach(() => {
    prisma = {
      providerAccount: { update: jest.fn().mockResolvedValue({}) },
      // No settings row yet — runOnce() falls back to LOW_BALANCE_THRESHOLD_CENTS.
      siteSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    router = { getAvailable: jest.fn() };
    pricing = { notifyAdmins: jest.fn().mockResolvedValue(undefined) };
    costSync = {
      reevaluateServicesForProvider: jest
        .fn()
        .mockResolvedValue({ paused: 2, resumed: 0 }),
    };
    svc = new ProviderBalanceMonitorService(
      prisma as never,
      router as never,
      pricing as never,
      costSync as never,
    );
  });

  it('persists the fresh live balance for a healthy provider, without disabling it', async () => {
    router.getAvailable.mockResolvedValue([
      {
        account: { id: 'acc-1', providerName: 'tellabot', label: null },
        adapter: {
          getBalanceCents: jest
            .fn()
            .mockResolvedValue(LOW_BALANCE_THRESHOLD_CENTS),
        },
      },
    ]);

    const result = await svc.runOnce();

    // Previously this tick never wrote anything for a healthy provider —
    // the admin Providers page's "Live Balance" column only ever changed
    // via its own manual sync button, even though a real check already
    // happened here every 5 minutes.
    expect(prisma.providerAccount.update).toHaveBeenCalledWith({
      where: { id: 'acc-1' },
      data: {
        liveBalanceCents: LOW_BALANCE_THRESHOLD_CENTS,
        healthStatus: 'healthy',
      },
    });
    expect(prisma.providerAccount.update).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ checked: 1, disabled: 0 });
  });

  it('disables a provider below the threshold, notifies admins, and re-evaluates its services', async () => {
    router.getAvailable.mockResolvedValue([
      {
        account: { id: 'acc-1', providerName: 'durian-rcs', label: 'Main' },
        adapter: { getBalanceCents: jest.fn().mockResolvedValue(199) },
      },
    ]);

    const result = await svc.runOnce();

    expect(prisma.providerAccount.update).toHaveBeenCalledWith({
      where: { id: 'acc-1' },
      data: { liveBalanceCents: 199, healthStatus: 'healthy' },
    });
    expect(prisma.providerAccount.update).toHaveBeenCalledWith({
      where: { id: 'acc-1' },
      data: { isActive: false },
    });
    expect(pricing.notifyAdmins).toHaveBeenCalledWith(
      'PROVIDER_BALANCE_LOW',
      expect.objectContaining({
        title: expect.stringContaining('Main (durian-rcs)'),
      }),
    );
    expect(costSync.reevaluateServicesForProvider).toHaveBeenCalledWith(
      'acc-1',
    );
    expect(result).toEqual({ checked: 1, disabled: 1 });
  });

  it('keeps checking other providers when one balance call fails', async () => {
    router.getAvailable.mockResolvedValue([
      {
        account: { id: 'acc-1', providerName: 'getatext', label: null },
        adapter: {
          getBalanceCents: jest.fn().mockRejectedValue(new Error('timeout')),
        },
      },
      {
        account: { id: 'acc-2', providerName: 'tellabot', label: null },
        adapter: { getBalanceCents: jest.fn().mockResolvedValue(10) },
      },
    ]);

    const result = await svc.runOnce();

    expect(prisma.providerAccount.update).toHaveBeenCalledWith({
      where: { id: 'acc-2' },
      data: { isActive: false },
    });
    expect(result).toEqual({ checked: 1, disabled: 1 });
  });

  it('uses the admin-configured threshold from SiteSetting over the default', async () => {
    prisma.siteSetting.findUnique.mockResolvedValue({
      providerLowBalanceThresholdCents: 1000, // admin set $10 instead of the $5 default
    });
    router.getAvailable.mockResolvedValue([
      {
        account: { id: 'acc-1', providerName: 'tellabot', label: null },
        // Above the $5 default, but below the admin's $10 — should still disable.
        adapter: { getBalanceCents: jest.fn().mockResolvedValue(700) },
      },
    ]);

    const result = await svc.runOnce();

    expect(prisma.providerAccount.update).toHaveBeenCalledWith({
      where: { id: 'acc-1' },
      data: { isActive: false },
    });
    expect(result.disabled).toBe(1);
  });

  it('keeps checking later providers when disabling an earlier one fails partway through', async () => {
    prisma.providerAccount.update
      .mockResolvedValueOnce({}) // acc-1's live-balance persist succeeds
      .mockRejectedValueOnce(new Error('db down')) // acc-1's disable write fails
      .mockResolvedValueOnce({}) // acc-2's live-balance persist succeeds
      .mockResolvedValueOnce({}); // acc-2's disable write succeeds
    router.getAvailable.mockResolvedValue([
      {
        account: { id: 'acc-1', providerName: 'getatext', label: null },
        adapter: { getBalanceCents: jest.fn().mockResolvedValue(10) },
      },
      {
        account: { id: 'acc-2', providerName: 'tellabot', label: null },
        adapter: { getBalanceCents: jest.fn().mockResolvedValue(20) },
      },
    ]);

    const result = await svc.runOnce();

    expect(prisma.providerAccount.update).toHaveBeenCalledTimes(4);
    // acc-1 failed mid-disable (not counted), acc-2 fully succeeded.
    expect(result).toEqual({ checked: 2, disabled: 1 });
  });

  it('falls back to the default threshold when reading SiteSetting fails', async () => {
    prisma.siteSetting.findUnique.mockRejectedValue(new Error('db down'));
    router.getAvailable.mockResolvedValue([
      {
        account: { id: 'acc-1', providerName: 'tellabot', label: null },
        adapter: { getBalanceCents: jest.fn().mockResolvedValue(10) },
      },
    ]);

    const result = await svc.runOnce();

    expect(result.disabled).toBe(1); // 10 cents is still below the $5 fallback
  });

  it('does nothing on tick when PROVIDER_BALANCE_MONITOR_ENABLED=false', async () => {
    const runSpy = jest.spyOn(svc, 'runOnce');
    process.env.PROVIDER_BALANCE_MONITOR_ENABLED = 'false';

    await svc.tick();

    expect(runSpy).not.toHaveBeenCalled();
    delete process.env.PROVIDER_BALANCE_MONITOR_ENABLED;
  });

  it('runs on tick by default (no env var set)', async () => {
    delete process.env.PROVIDER_BALANCE_MONITOR_ENABLED;
    router.getAvailable.mockResolvedValue([]);
    const runSpy = jest.spyOn(svc, 'runOnce');

    await svc.tick();

    expect(runSpy).toHaveBeenCalled();
  });
});
