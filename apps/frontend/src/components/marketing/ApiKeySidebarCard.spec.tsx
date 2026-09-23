import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ApiKeySidebarCard } from './ApiKeySidebarCard';

/**
 * ADR-007 regression coverage — the actual bug: handleGenerate() had no
 * catch block at all (a network failure became an unhandled promise
 * rejection) and, on a non-ok response, did nothing but reset the button —
 * the user had no idea their click failed. Fixed by adding an error state
 * shown in the card, covering both the non-ok-response and network-failure
 * paths.
 */
describe('ApiKeySidebarCard', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  function mockSignedInNoKey() {
    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/me') {
        return Promise.resolve({ ok: true, json: async () => ({ hasApiKey: false }) });
      }
      return Promise.reject(new Error('unexpected fetch: ' + url));
    });
  }

  async function clickGenerate() {
    const button = await screen.findByRole('button', { name: /generate key/i });
    fireEvent.click(button);
  }

  it('shows the real backend message when generation fails with a non-ok JSON response', async () => {
    mockSignedInNoKey();
    render(<ApiKeySidebarCard />);
    await clickGenerate();

    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/me/api-key') {
        return Promise.resolve({
          ok: false,
          json: async () => ({ message: 'Too many requests. Please slow down.' }),
        });
      }
      return Promise.reject(new Error('unexpected fetch: ' + url));
    });

    const button = await screen.findByRole('button', { name: /generate key/i });
    fireEvent.click(button);

    expect(
      await screen.findByText('Too many requests. Please slow down.'),
    ).toBeInTheDocument();
  });

  it('falls back to a generic message instead of crashing when the error body is not valid JSON', async () => {
    mockSignedInNoKey();
    render(<ApiKeySidebarCard />);

    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/me') return Promise.resolve({ ok: true, json: async () => ({ hasApiKey: false }) });
      if (url === '/api/me/api-key') {
        return Promise.resolve({
          ok: false,
          json: async () => {
            throw new SyntaxError('Unexpected end of JSON input');
          },
        });
      }
      return Promise.reject(new Error('unexpected fetch: ' + url));
    });

    await clickGenerate();

    expect(
      await screen.findByText('Could not generate a key. Please try again.'),
    ).toBeInTheDocument();
  });

  it('shows a network-failure message instead of an unhandled rejection when the request itself throws', async () => {
    mockSignedInNoKey();
    render(<ApiKeySidebarCard />);

    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/me') return Promise.resolve({ ok: true, json: async () => ({ hasApiKey: false }) });
      if (url === '/api/me/api-key') return Promise.reject(new Error('network down'));
      return Promise.reject(new Error('unexpected fetch: ' + url));
    });

    await clickGenerate();

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });

  it('shows the new key on success, with no error message', async () => {
    mockSignedInNoKey();
    render(<ApiKeySidebarCard />);

    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/me') return Promise.resolve({ ok: true, json: async () => ({ hasApiKey: false }) });
      if (url === '/api/me/api-key') {
        return Promise.resolve({ ok: true, json: async () => ({ apiKey: 'sk_live_abc123' }) });
      }
      return Promise.reject(new Error('unexpected fetch: ' + url));
    });

    await clickGenerate();

    expect(await screen.findByText('sk_live_abc123')).toBeInTheDocument();
    expect(screen.queryByText(/could not/i)).not.toBeInTheDocument();
  });

  it('clears a previous error on a subsequent successful attempt', async () => {
    mockSignedInNoKey();
    render(<ApiKeySidebarCard />);

    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/me') return Promise.resolve({ ok: true, json: async () => ({ hasApiKey: false }) });
      if (url === '/api/me/api-key') return Promise.reject(new Error('network down'));
      return Promise.reject(new Error('unexpected fetch: ' + url));
    });
    await clickGenerate();
    await waitFor(() =>
      expect(screen.getByText('Could not reach the server. Please try again.')).toBeInTheDocument(),
    );

    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/me/api-key') {
        return Promise.resolve({ ok: true, json: async () => ({ apiKey: 'sk_live_xyz789' }) });
      }
      return Promise.reject(new Error('unexpected fetch: ' + url));
    });
    await clickGenerate();

    await waitFor(() => expect(screen.getByText('sk_live_xyz789')).toBeInTheDocument());
    expect(screen.queryByText('Could not reach the server. Please try again.')).not.toBeInTheDocument();
  });
});
