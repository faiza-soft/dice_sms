import { act, render, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import type { ComponentProps } from 'react';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(),
}));

// Renders nothing itself but fires onReady right after mount, as if the
// Google script had already loaded — deferred to an effect (not called
// synchronously during render) because GoogleSignInButton's own
// initialize() bails out unless buttonRef.current is already attached,
// which only happens after commit. The real next/script's onReady fires
// well after commit too (once the actual <script> tag loads), so this
// matches real timing, not just real behavior.
jest.mock('next/script', () => ({
  __esModule: true,
  // A named function expression, not an anonymous arrow assigned to
  // `default` — eslint-plugin-react-hooks only recognizes a Hook call as
  // being inside a component when the enclosing function's own name starts
  // with an uppercase letter.
  default: function MockScript(props: ComponentProps<'script'> & { onReady?: () => void }) {
    useEffect(() => {
      props.onReady?.();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return null;
  },
}));

// GOOGLE_CLIENT_ID is read from process.env at module-evaluation time, once,
// at import — this test suite must run with NEXT_PUBLIC_GOOGLE_CLIENT_ID
// set in the actual process environment (see package.json's test script/CI
// config), not set dynamically inside a test: that would need
// jest.resetModules(), which also re-requires React itself, breaking the
// hook dispatcher @testing-library/react's `render()` already holds a
// reference to.
import { GoogleSignInButton } from './GoogleSignInButton';

/**
 * ADR-006 regression coverage — the actual bug: handleCredential's entire
 * error path was `if (!res.ok) return;`, so a failed backend sign-in
 * (banned account, expired idToken, backend error) left the user with no
 * feedback at all. Fixed to parse and show the real backend message, with
 * a network-failure and generic fallback too.
 */
describe('GoogleSignInButton', () => {
  let initializeCallback: ((response: { credential: string }) => void) | undefined;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockPush.mockClear();
    initializeCallback = undefined;
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
    (window as unknown as { google: unknown }).google = {
      accounts: {
        id: {
          initialize: (config: { callback: (r: { credential: string }) => void }) => {
            initializeCallback = config.callback;
          },
          renderButton: jest.fn(),
        },
      },
    };
  });

  async function fireCredential() {
    await waitFor(() => expect(initializeCallback).toBeDefined());
    await act(async () => {
      initializeCallback!({ credential: 'fake-id-token' });
    });
  }

  it('shows the real backend error message on a failed sign-in instead of doing nothing', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ message: 'This Google account is banned.' }),
    });
    render(<GoogleSignInButton />);

    await fireCredential();

    expect(await screen.findByText('This Google account is banned.')).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('falls back to a safe generic message when the backend error body has no message', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    render(<GoogleSignInButton />);

    await fireCredential();

    expect(
      await screen.findByText('Google sign-in could not be completed.'),
    ).toBeInTheDocument();
  });

  it('shows a network-failure message when the request itself throws', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    render(<GoogleSignInButton />);

    await fireCredential();

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });

  it('redirects on success and shows no error', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ user: { role: 'user' } }),
    });
    render(<GoogleSignInButton />);

    await fireCredential();

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard'));
    expect(screen.queryByText(/could not/i)).not.toBeInTheDocument();
  });

  it('ignores a second credential callback while the first request is still in flight', async () => {
    let resolveFirst!: (v: { ok: boolean; json: () => Promise<unknown> }) => void;
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve;
      }),
    );
    render(<GoogleSignInButton />);
    await waitFor(() => expect(initializeCallback).toBeDefined());

    act(() => {
      initializeCallback!({ credential: 'first' });
      initializeCallback!({ credential: 'second' }); // should be a no-op — still submitting
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveFirst({ ok: true, json: async () => ({ user: { role: 'user' } }) });
    });
    await waitFor(() => expect(mockPush).toHaveBeenCalled());
  });
});
