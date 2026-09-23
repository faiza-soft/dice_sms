import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminFeaturesClient } from './AdminFeaturesClient';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: Object.assign(() => {}, {
    loading: () => 'toast-id',
    success: () => {},
    error: () => {},
  }),
}));

const feature = {
  id: 'feat-1',
  icon: 'ShieldIcon',
  title: 'Instant Numbers',
  body: 'Get a number instantly.',
  sortOrder: 0,
  isActive: true,
};

/** ADR-006 regression coverage — delete used to fire immediately, no confirmation. */
describe('AdminFeaturesClient — delete confirmation', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        return Promise.resolve({ ok: true, json: async () => ({}) });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ items: [feature], total: 1, page: 1, limit: 20, pageCount: 1 }),
      });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('does not call DELETE when the trash icon is clicked — shows a confirmation first', async () => {
    render(<AdminFeaturesClient initialData={{ items: [feature], total: 1, page: 1, limit: 20, pageCount: 1 }} />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Delete feature?')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });

  it('Cancel closes the dialog without deleting', async () => {
    render(<AdminFeaturesClient initialData={{ items: [feature], total: 1, page: 1, limit: 20, pageCount: 1 }} />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen.queryByText('Delete feature?')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });

  it('Confirm deletes exactly once', async () => {
    render(<AdminFeaturesClient initialData={{ items: [feature], total: 1, page: 1, limit: 20, pageCount: 1 }} />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, delete' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/admin/features/feat-1', expect.objectContaining({ method: 'DELETE' })),
    );
    const deleteCalls = fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');
    expect(deleteCalls).toHaveLength(1);
  });
});
