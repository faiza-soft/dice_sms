import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminFaqClient } from './AdminFaqClient';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: Object.assign(() => {}, {
    loading: () => 'toast-id',
    success: () => {},
    error: () => {},
  }),
}));

const item = {
  id: 'faq-1',
  category: 'Billing',
  question: 'How do refunds work?',
  answer: 'Contact support.',
  sortOrder: 0,
  isActive: true,
};

/** ADR-006 regression coverage — delete used to fire immediately, no confirmation. */
describe('AdminFaqClient — delete confirmation', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        return Promise.resolve({ ok: true, json: async () => ({}) });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ items: [item], total: 1, page: 1, limit: 20, pageCount: 1 }),
      });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('does not call DELETE when the trash icon is clicked — shows a confirmation first', async () => {
    render(<AdminFaqClient initialData={{ items: [item], total: 1, page: 1, limit: 20, pageCount: 1 }} />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Delete FAQ item?')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });

  it('Cancel closes the dialog without deleting', async () => {
    render(<AdminFaqClient initialData={{ items: [item], total: 1, page: 1, limit: 20, pageCount: 1 }} />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen.queryByText('Delete FAQ item?')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });

  it('Confirm deletes exactly once', async () => {
    render(<AdminFaqClient initialData={{ items: [item], total: 1, page: 1, limit: 20, pageCount: 1 }} />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, delete' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/admin/faq/faq-1', expect.objectContaining({ method: 'DELETE' })),
    );
    const deleteCalls = fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');
    expect(deleteCalls).toHaveLength(1);
  });
});
