import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PaymentsClient } from './PaymentsClient';
import { useWalletStore } from '@/stores/walletStore';
import type { Transaction } from '@/lib/dashboardFormat';
import type { Paginated } from '@/lib/pagination';

const mockReplace = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => '/payments',
}));

/**
 * Covers the deposit-history/payments page — a previous session's audit
 * flagged this whole class of money-handling frontend component as having
 * zero test coverage.
 */
describe('PaymentsClient', () => {
  const tx: Transaction = {
    id: 'tx-1',
    type: 'DEPOSIT',
    amountCents: 5000,
    balanceAfterCents: 5000,
    createdAt: '2026-09-01T00:00:00.000Z',
    meta: { gatewayPaymentId: 'gw-payment-1', payCurrency: 'btc' },
  };

  // limit: 10 matches PaymentsClient's own default (syncUrl only puts
  // `limit` in the query string when it differs from 10) — keeps the URL
  // assertions below free of an incidental `limit=` param.
  const history: Paginated<Transaction> = {
    items: [tx],
    total: 1,
    page: 1,
    limit: 10,
    pageCount: 1,
  };

  let fetchMock: jest.Mock;
  let clipboardWriteText: jest.Mock;

  beforeEach(() => {
    mockReplace.mockClear();
    useWalletStore.setState({ balanceCents: null, transactions: [] });
    fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => history });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
    clipboardWriteText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText: clipboardWriteText } });
  });

  it('renders the deposit method and transaction reference from server-provided data', () => {
    render(<PaymentsClient initialHistory={history} initialSearch="" />);

    expect(screen.getByText('Bitcoin (BTC)')).toBeInTheDocument();
    expect(screen.getByText(/gw-payment-1/)).toBeInTheDocument();
  });

  it('opens the Add Funds modal (deposit-only, no transfer tab) from the header action', () => {
    render(<PaymentsClient initialHistory={history} initialSearch="" />);

    fireEvent.click(screen.getByRole('button', { name: /Deposit Funds/ }));

    expect(screen.getByText('Add Funds to Wallet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Transfer' })).not.toBeInTheDocument();
  });

  it('copies the transaction id to the clipboard and shows a confirmation', async () => {
    render(<PaymentsClient initialHistory={history} initialSearch="" />);

    fireEvent.click(screen.getByRole('button', { name: 'Copy ID' }));

    await waitFor(() => expect(clipboardWriteText).toHaveBeenCalledWith('gw-payment-1'));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('submits a search, updates the URL, and refetches with the deposits-only tab', async () => {
    render(<PaymentsClient initialHistory={history} initialSearch="" />);

    fireEvent.change(screen.getByPlaceholderText('Search by transaction ID...'), {
      target: { value: 'gw-payment-1' },
    });
    fireEvent.submit(screen.getByPlaceholderText('Search by transaction ID...').closest('form')!);

    expect(mockReplace).toHaveBeenCalledWith('/payments?search=gw-payment-1', { scroll: false });
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('tab=deposits'),
        expect.objectContaining({ cache: 'no-store' }),
      ),
    );
  });

  it('keeps the existing table instead of crashing when a refetch fails over the network', async () => {
    render(<PaymentsClient initialHistory={history} initialSearch="" />);
    fetchMock.mockRejectedValue(new Error('network down'));

    fireEvent.change(screen.getByPlaceholderText('Search by transaction ID...'), {
      target: { value: 'x' },
    });
    fireEvent.submit(screen.getByPlaceholderText('Search by transaction ID...').closest('form')!);

    // The original server-rendered row is still on screen — the failed
    // client refetch didn't wipe it.
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.getByText(/gw-payment-1/)).toBeInTheDocument();
  });
});
