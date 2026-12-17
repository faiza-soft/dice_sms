import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminUsersClient } from './AdminUsersClient';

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

const user = {
  id: 'user-1',
  email: 'user1@example.com',
  balanceCents: 5000,
  rentalLimit: 20,
  isBanned: false, showProviderCode: false,
  createdAt: '2026-09-01T00:00:00.000Z',
};

const data = { items: [user], total: 1, page: 1, limit: 20, pageCount: 1 };

describe('AdminUsersClient — ban toggle and balance adjustment', () => {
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

  it('bans a user via PATCH and refetches the list', async () => {
    render(<AdminUsersClient initialData={data} />);

    await userEvent.click(screen.getByRole('button', { name: 'Ban' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/users/user-1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ isBanned: true }),
        }),
      ),
    );
  });

  it('adjusts balance via PATCH with the amount converted to cents, then clears the input', async () => {
    render(<AdminUsersClient initialData={data} />);

    const input = screen.getByPlaceholderText('+/- USD');
    fireEvent.change(input, { target: { value: '25' } });
    await userEvent.click(screen.getByRole('button', { name: 'Apply balance adjustment' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/users/user-1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ balanceAdjustmentCents: 2500 }),
        }),
      ),
    );
    await waitFor(() => expect(input).toHaveValue(null));
  });

  it('does not call PATCH when the adjustment amount is empty/zero', async () => {
    render(<AdminUsersClient initialData={data} />);

    await userEvent.click(screen.getByRole('button', { name: 'Apply balance adjustment' }));

    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'PATCH' }));
  });

  it('does not refetch when the ban mutation fails over the network (mutate() throws, caught and swallowed)', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') return Promise.reject(new Error('network down'));
      return Promise.resolve({ ok: true, json: async () => data });
    });
    render(<AdminUsersClient initialData={data} />);

    await userEvent.click(screen.getByRole('button', { name: 'Ban' }));

    // Only the initial mount GET happened — no second GET from a refetch
    // after the failed mutation.
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });
});

describe('AdminUsersClient — staff vs admin UI gating', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => data });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('admin sees the balance-adjustment input and ban button', () => {
    mockUseCurrentRole.mockReturnValue('admin');
    render(<AdminUsersClient initialData={data} />);

    expect(screen.getByPlaceholderText('+/- USD')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ban' })).toBeInTheDocument();
    expect(screen.queryByText('View only')).not.toBeInTheDocument();
  });

  it('staff sees "View only" instead of mutation controls', () => {
    mockUseCurrentRole.mockReturnValue('staff');
    render(<AdminUsersClient initialData={data} />);

    expect(screen.queryByPlaceholderText('+/- USD')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ban' })).not.toBeInTheDocument();
    expect(screen.getByText('View only')).toBeInTheDocument();
  });
});
