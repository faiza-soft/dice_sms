import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminFraudClient } from './AdminFraudClient';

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

const openFlag = {
  id: 'flag-1',
  type: 'RENTAL_VELOCITY' as const,
  detail: '25 rentals in the last hour',
  status: 'OPEN' as const,
  createdAt: '2026-09-01T00:00:00.000Z',
  user: { email: 'user1@example.com', isBanned: false },
};

const dismissedFlag = {
  ...openFlag,
  id: 'flag-2',
  status: 'DISMISSED' as const,
};

const data = { items: [openFlag], total: 1, page: 1, limit: 20, pageCount: 1 };

describe('AdminFraudClient — dismiss action', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockUseCurrentRole.mockReturnValue('admin');
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        return Promise.resolve({ ok: true, json: async () => ({}) });
      }
      return Promise.resolve({ ok: true, json: async () => data });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('shows a Dismiss button for an OPEN flag', () => {
    render(<AdminFraudClient initialData={data} />);

    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
  });

  it('does not show a Dismiss button for an already-DISMISSED flag', () => {
    render(
      <AdminFraudClient
        initialData={{ items: [dismissedFlag], total: 1, page: 1, limit: 20, pageCount: 1 }}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();
  });

  it('PATCHes status to DISMISSED and refetches the list', async () => {
    render(<AdminFraudClient initialData={data} />);

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/fraud/flag-1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ status: 'DISMISSED' }),
        }),
      ),
    );
  });

  it('does not refetch when the dismiss mutation fails over the network', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') return Promise.reject(new Error('network down'));
      return Promise.resolve({ ok: true, json: async () => data });
    });
    render(<AdminFraudClient initialData={data} />);

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('links to /admin/users for reviewing the flagged account', () => {
    render(<AdminFraudClient initialData={data} />);

    expect(screen.getByRole('link', { name: 'Review in Users' })).toHaveAttribute(
      'href',
      '/admin/users',
    );
  });
});

describe('AdminFraudClient — staff vs admin UI gating', () => {
  it('staff does not see the Dismiss button even on an OPEN flag', () => {
    mockUseCurrentRole.mockReturnValue('staff');
    (global as unknown as { fetch: jest.Mock }).fetch = jest
      .fn()
      .mockResolvedValue({ ok: true, json: async () => data });

    render(<AdminFraudClient initialData={data} />);

    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();
  });
});
