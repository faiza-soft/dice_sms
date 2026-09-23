import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TwoFactorVerifyForm } from './TwoFactorVerifyForm';
import { PENDING_2FA_KEY } from './LoginForm';

const mockPush = jest.fn();
const mockSearchParams = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => mockSearchParams,
}));

/**
 * ADR-007 regression coverage — the actual bug: `res.json()` was called
 * with no fallback in both handleSubmit and handleResend, so a non-JSON
 * error body threw and fell into the outer catch, showing "Could not reach
 * the server" instead of the endpoint-specific fallback message.
 */
describe('TwoFactorVerifyForm', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockPush.mockClear();
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
    sessionStorage.setItem(PENDING_2FA_KEY, 'pending-token-1');
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  async function fillAndSubmit() {
    const input = await screen.findByPlaceholderText('123456');
    fireEvent.change(input, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /verify & sign in/i }));
  }

  it('shows the real backend message on a non-ok JSON response', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ message: 'That code has expired.' }),
    });
    render(<TwoFactorVerifyForm />);

    await fillAndSubmit();

    expect(await screen.findByText('That code has expired.')).toBeInTheDocument();
  });

  it('falls back to a generic message instead of crashing when the error body is not valid JSON', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => {
        throw new SyntaxError('Unexpected end of JSON input');
      },
    });
    render(<TwoFactorVerifyForm />);

    await fillAndSubmit();

    expect(await screen.findByText('Invalid two-factor code')).toBeInTheDocument();
  });

  it('shows a network-failure message when the request itself throws', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    render(<TwoFactorVerifyForm />);

    await fillAndSubmit();

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });

  it('redirects to the dashboard on success', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ user: { role: 'user' } }),
    });
    render(<TwoFactorVerifyForm />);

    await fillAndSubmit();

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard'));
  });
});
