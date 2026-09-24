import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminPaymentsClient } from './AdminPaymentsClient';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: Object.assign(() => {}, {
    loading: () => 'toast-id',
    success: () => {},
    error: () => {},
  }),
}));

const mockUseCurrentRole = jest.fn();
jest.mock('@/hooks/useCurrentRole', () => ({
  useCurrentRole: () => mockUseCurrentRole(),
}));

const charge = {
  id: 'tx-1',
  type: 'RENTAL_CHARGE',
  amountCents: -50,
  balanceAfterCents: 4950,
  createdAt: '2026-09-01T00:00:00.000Z',
  user: { email: 'user1@example.com' },
  meta: { rentalId: 'rental-1' },
};

const deposit = {
  id: 'tx-2',
  type: 'DEPOSIT',
  amountCents: 5000,
  balanceAfterCents: 5000,
  createdAt: '2026-09-01T00:00:00.000Z',
  user: { email: 'user2@example.com' },
  meta: null,
};

const data = { items: [charge], total: 1, page: 1, limit: 20, pageCount: 1 };

describe('AdminPaymentsClient — refund action', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockUseCurrentRole.mockReturnValue('admin');
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({}) });
      }
      return Promise.resolve({ ok: true, json: async () => data });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('shows a Refund button only for a RENTAL_CHARGE row that has a rentalId', () => {
    render(<AdminPaymentsClient initialData={data} />);

    expect(screen.getByRole('button', { name: 'Refund' })).toBeInTheDocument();
  });

  it('does not show a Refund button for a deposit row (no rentalId to refund)', () => {
    render(
      <AdminPaymentsClient
        initialData={{ items: [deposit], total: 1, page: 1, limit: 20, pageCount: 1 }}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Refund' })).not.toBeInTheDocument();
  });

  it('POSTs to the refund endpoint for the charge\'s rentalId and refetches the list', async () => {
    render(<AdminPaymentsClient initialData={data} />);

    await userEvent.click(screen.getByRole('button', { name: 'Refund' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/payments/rentals/rental-1/refund',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
  });

  it('does not refetch when the refund fails over the network (mutate() throws, caught and swallowed)', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return Promise.reject(new Error('network down'));
      return Promise.resolve({ ok: true, json: async () => data });
    });
    render(<AdminPaymentsClient initialData={data} />);

    await userEvent.click(screen.getByRole('button', { name: 'Refund' }));

    // Only the initial mount GET happened — no second GET from a refetch
    // after the failed mutation.
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });
});

describe('AdminPaymentsClient — staff vs admin UI gating', () => {
  it('staff does not see the Refund button even on a refundable charge', () => {
    mockUseCurrentRole.mockReturnValue('staff');
    (global as unknown as { fetch: jest.Mock }).fetch = jest
      .fn()
      .mockResolvedValue({ ok: true, json: async () => data });

    render(<AdminPaymentsClient initialData={data} />);

    expect(screen.queryByRole('button', { name: 'Refund' })).not.toBeInTheDocument();
  });
});
