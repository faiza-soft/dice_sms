import { render, screen } from '@testing-library/react';
import { ActiveRentalsTable } from './ActiveRentalsTable';
import type { Rental } from '@/lib/dashboardFormat';

jest.mock('@/stores/rentalsStore', () => ({
  useRentalsPolling: () => {},
  useRentalsStore: {
    getState: () => ({ hydrate: () => {} }),
  },
}));

/**
 * 2026-10-08 regression coverage — the actual bug: RentalPollingProcessor
 * no longer force-expires a WAITING rental the instant expiresAt passes
 * (it keeps checking the provider for up to 30 more minutes in case a
 * code is just running late), but this table's "Time Left" column still
 * flipped straight to the literal word "Expired" the moment the clock hit
 * zero — flatly contradicting the "SMS Received: Waiting…" cell right next
 * to it on the exact same still-WAITING row.
 */
describe('ActiveRentalsTable — Time Left column vs. the no-longer-clock-driven expiry', () => {
  function makeRental(overrides: Partial<Rental> = {}): Rental {
    return {
      id: 'rental-1',
      serviceName: 'Discord',
      serviceCode: 'discord',
      phoneNumber: '+12095664707',
      code: null,
      smsCodes: [],
      status: 'WAITING',
      costCents: 19,
      multipleSms: false,
      isLtr: false,
      autoRenew: false,
      expiresAt: new Date(Date.now() - 60_000).toISOString(), // 1 minute past its nominal window
      createdAt: new Date(Date.now() - 8 * 60_000).toISOString(),
      ...overrides,
    };
  }

  beforeEach(() => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest
      .fn()
      .mockResolvedValue({ ok: false, json: async () => ({}) });
  });

  it('shows "Still checking…" instead of "Expired" for a WAITING rental past its nominal window', () => {
    const rental = makeRental();
    render(
      <ActiveRentalsTable
        initialRentals={[rental]}
        initialHistory={{ items: [rental], total: 1, page: 1, limit: 6, pageCount: 1 }}
      />,
    );

    expect(screen.getByText('Still checking…')).toBeInTheDocument();
    expect(screen.queryByText('Expired')).not.toBeInTheDocument();
  });

  it('still shows a real countdown for a WAITING rental inside its nominal window', () => {
    const rental = makeRental({ expiresAt: new Date(Date.now() + 5 * 60_000).toISOString() });
    render(
      <ActiveRentalsTable
        initialRentals={[rental]}
        initialHistory={{ items: [rental], total: 1, page: 1, limit: 6, pageCount: 1 }}
      />,
    );

    expect(screen.queryByText('Still checking…')).not.toBeInTheDocument();
    expect(screen.getByText(/^4:5\d|^5:00$/)).toBeInTheDocument();
  });
});
