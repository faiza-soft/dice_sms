import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WalletClient } from './WalletClient';
import { useWalletStore } from '@/stores/walletStore';
import type { Transaction, WalletData } from '@/lib/dashboardFormat';
import type { Paginated } from '@/lib/pagination';

const mockSearchParams = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useSearchParams: () => mockSearchParams,
}));

/**
 * Covers the wallet summary/history load path (fetchHistory, refreshSummary)
 * and the Add Funds entry point — a previous session's audit flagged this
 * whole class of money-handling frontend component as having zero test
 * coverage. Both fetch helpers here already correctly try/catch (no bug to
 * fix), so this locks in that "network failure keeps the last-known data on
 * screen instead of crashing" contract as a regression guard.
 */
describe('WalletClient', () => {
  const wallet: WalletData = {
    balanceCents: 5000,
    transactions: [],
    totalDepositedCents: 10000,
    totalSpentCents: 3200,
    transactionCounts: { all: 2, deposits: 1, rentals: 1, refunds: 0, referrals: 0 },
  };

  const tx: Transaction = {
    id: 'tx-1',
    type: 'DEPOSIT',
    amountCents: 5000,
    balanceAfterCents: 5000,
    createdAt: '2026-09-01T00:00:00.000Z',
    meta: { gatewayPaymentId: 'gw-1' },
  };

  const history: Paginated<Transaction> = {
    items: [tx],
    total: 1,
    page: 1,
    limit: 20,
    pageCount: 1,
  };

  let fetchMock: jest.Mock;

  beforeEach(() => {
    useWalletStore.setState({ balanceCents: null, transactions: [] });
    fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => history,
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('renders the initial balance/deposited/spent stat cards from server-provided data', () => {
    render(<WalletClient initialWallet={wallet} initialHistory={history} />);

    expect(screen.getByText('$50.00')).toBeInTheDocument(); // balance
    expect(screen.getByText('$100.00')).toBeInTheDocument(); // total deposited
  });

  it('requests the transaction history with the current page/limit on mount', async () => {
    render(<WalletClient initialWallet={wallet} initialHistory={history} />);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/wallet/transactions?page=1&limit=20',
        expect.objectContaining({ cache: 'no-store' }),
      ),
    );
  });

  it('keeps the existing table instead of crashing when a history refetch fails over the network', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    render(<WalletClient initialWallet={wallet} initialHistory={history} />);

    // The initial server-rendered row is still there — the failed client
    // refetch didn't wipe it.
    expect(await screen.findByText('gw-1')).toBeInTheDocument();
  });

  it('opens the Add Funds modal from the header action', () => {
    render(<WalletClient initialWallet={wallet} initialHistory={history} />);

    fireEvent.click(screen.getByRole('button', { name: /Add Funds/ }));

    expect(screen.getByText('Add Funds to Wallet')).toBeInTheDocument();
  });

  it('re-fetches the summary once the deposit popup closes, updating the stat cards from the fresh response', async () => {
    const updatedWallet: WalletData = { ...wallet, balanceCents: 7500, totalDepositedCents: 12500 };
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === '/api/wallet/deposit' && init?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ checkoutUrl: 'https://pay.example/gw-2' }) });
      }
      if (url === '/api/wallet') {
        return Promise.resolve({ ok: true, json: async () => updatedWallet });
      }
      return Promise.resolve({ ok: true, json: async () => history });
    });
    // The deposit checkout now opens in a new tab (AddFundsModal.spec.tsx
    // covers that flow's own mechanics in detail, including the blank-tab-
    // opened-synchronously-then-navigated pattern this mock also needs to
    // satisfy) — only what matters here is that WalletClient's
    // refreshSummary (passed as onDeposited) actually runs once that tab
    // closes and the stat cards reflect the fresh data. Kept as its own
    // mutable type (not `Window`, whose `closed` is declared read-only) so
    // the test can flip it below; only cast to `Window` where
    // mockReturnValue needs it.
    const popup: {
      closed: boolean;
      close: jest.Mock;
      location: { href: string };
      document: { write: jest.Mock };
    } = {
      closed: false,
      close: jest.fn(),
      location: { href: '' },
      document: { write: jest.fn() },
    };
    const openMock = jest.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    jest.useFakeTimers();
    try {
      render(<WalletClient initialWallet={wallet} initialHistory={history} />);

      fireEvent.click(screen.getByRole('button', { name: /Add Funds/ }));
      fireEvent.click(await screen.findByRole('button', { name: /Deposit \$25/ }));
      await waitFor(() => expect(openMock).toHaveBeenCalled());

      popup.closed = true;
      await jest.advanceTimersByTimeAsync(1000);

      expect(await screen.findByText('$75.00')).toBeInTheDocument();
      expect(screen.getByText('$125.00')).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
      openMock.mockRestore();
    }
  });
});
