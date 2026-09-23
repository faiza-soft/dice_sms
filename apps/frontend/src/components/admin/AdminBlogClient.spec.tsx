import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminBlogClient } from './AdminBlogClient';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: Object.assign(() => {}, {
    loading: () => 'toast-id',
    success: () => {},
    error: () => {},
  }),
}));

const post = {
  id: 'post-1',
  slug: 'hello-world',
  title: 'Hello World',
  excerpt: 'An excerpt',
  content: '<p>Body</p>',
  coverImageUrl: null,
  category: 'News',
  authorName: 'Admin',
  authorRole: 'Team',
  isPublished: true,
  publishedAt: null,
  createdAt: new Date().toISOString(),
};

/** ADR-006 regression coverage — delete used to fire immediately, no confirmation. */
describe('AdminBlogClient — delete confirmation', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        return Promise.resolve({ ok: true, json: async () => ({}) });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ items: [post], total: 1, page: 1, limit: 20, pageCount: 1 }),
      });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('does not call DELETE when the trash icon is clicked — shows a confirmation first', async () => {
    render(<AdminBlogClient initialData={{ items: [post], total: 1, page: 1, limit: 20, pageCount: 1 }} />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Delete blog post?')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });

  it('Cancel closes the dialog without deleting', async () => {
    render(<AdminBlogClient initialData={{ items: [post], total: 1, page: 1, limit: 20, pageCount: 1 }} />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen.queryByText('Delete blog post?')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });

  it('Confirm deletes exactly once', async () => {
    render(<AdminBlogClient initialData={{ items: [post], total: 1, page: 1, limit: 20, pageCount: 1 }} />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, delete' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/admin/blog/post-1', expect.objectContaining({ method: 'DELETE' })),
    );
    const deleteCalls = fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');
    expect(deleteCalls).toHaveLength(1);
  });
});
