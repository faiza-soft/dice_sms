import { fireEvent, render, screen } from '@testing-library/react';
import { VerifyEmailPanel } from './VerifyEmailPanel';

const mockPush = jest.fn();
const mockSearchParams = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => mockSearchParams,
}));

/**
 * ADR-007 — VerifyEmailPanel already guarded every res.json() call with
 * .catch(() => ({})), unlike ForgotPasswordForm/TwoFactorVerifyForm which
 * were missing it. No code change needed here; this locks in that the
 * existing correct behavior (a non-JSON error body degrades to the
 * endpoint's fallback message, not a crash) keeps working.
 */
describe('VerifyEmailPanel', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockPush.mockClear();
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  // No ?token param on these renders, so the panel goes straight to the
  // code-entry form — the /api/me lookup in its mount effect is stubbed to
  // never resolve, keeping that path out of these tests entirely.
  function renderAwaitingCode() {
    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/me') return new Promise(() => undefined);
      return Promise.reject(new Error('unexpected fetch: ' + url));
    });
    return render(<VerifyEmailPanel />);
  }

  async function fillAndSubmitCode() {
    const input = await screen.findByLabelText('Verification code');
    fireEvent.change(input, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /verify email/i }));
  }

  it('shows the real backend message on a non-ok JSON response when submitting the code', async () => {
    renderAwaitingCode();
    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/me') return new Promise(() => undefined);
      if (url === '/api/auth/verify-email/code') {
        return Promise.resolve({
          ok: false,
          json: async () => ({ message: 'That code has expired.' }),
        });
      }
      return Promise.reject(new Error('unexpected fetch: ' + url));
    });

    await fillAndSubmitCode();

    expect(await screen.findByText('That code has expired.')).toBeInTheDocument();
  });

  it('falls back to the generic message instead of crashing when the code-verification error body is not valid JSON', async () => {
    renderAwaitingCode();
    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/me') return new Promise(() => undefined);
      if (url === '/api/auth/verify-email/code') {
        return Promise.resolve({
          ok: false,
          json: async () => {
            throw new SyntaxError('Unexpected end of JSON input');
          },
        });
      }
      return Promise.reject(new Error('unexpected fetch: ' + url));
    });

    await fillAndSubmitCode();

    expect(
      await screen.findByText('That code is incorrect or has expired.'),
    ).toBeInTheDocument();
  });

  it('shows a network-failure message when the code-verification request itself throws', async () => {
    renderAwaitingCode();
    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/me') return new Promise(() => undefined);
      if (url === '/api/auth/verify-email/code') return Promise.reject(new Error('network down'));
      return Promise.reject(new Error('unexpected fetch: ' + url));
    });

    await fillAndSubmitCode();

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });
});
