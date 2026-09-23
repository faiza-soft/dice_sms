import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DeleteAccountPanel } from './DeleteAccountPanel';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

/**
 * ADR-007 regression coverage — the actual bug: handleDelete() was
 * try{...}finally{...} with no catch, and res.json() was unguarded — a
 * network failure on this sensitive, hard-to-retry-mentally action was
 * silently swallowed as an unhandled rejection with no error shown.
 */
describe('DeleteAccountPanel', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockPush.mockClear();
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  function openConfirmAndSubmit() {
    fireEvent.click(screen.getByRole('button', { name: /delete account/i }));
    fireEvent.change(screen.getByPlaceholderText('Confirm your password'), {
      target: { value: 'hunter2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /permanently delete/i }));
  }

  it('shows a network-failure message instead of an unhandled rejection when the request itself throws', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    render(<DeleteAccountPanel />);

    openConfirmAndSubmit();

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('shows the real backend message on an incorrect password', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ message: 'Incorrect password, try again.' }),
    });
    render(<DeleteAccountPanel />);

    openConfirmAndSubmit();

    expect(
      await screen.findByText('Incorrect password, try again.'),
    ).toBeInTheDocument();
  });

  it('falls back to a generic message instead of crashing when the error body is not valid JSON', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => {
        throw new SyntaxError('Unexpected end of JSON input');
      },
    });
    render(<DeleteAccountPanel />);

    openConfirmAndSubmit();

    expect(await screen.findByText('Incorrect password.')).toBeInTheDocument();
  });

  it('still redirects to /login on success even if the best-effort logout call fails', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/auth/delete-account') {
        return Promise.resolve({ ok: true, json: async () => ({}) });
      }
      if (url === '/api/auth/logout') {
        return Promise.reject(new Error('network down'));
      }
      return Promise.reject(new Error('unexpected fetch: ' + url));
    });
    render(<DeleteAccountPanel />);

    openConfirmAndSubmit();

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/login'));
  });
});
