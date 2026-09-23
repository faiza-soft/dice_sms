import { fireEvent, render, screen } from '@testing-library/react';
import { ForgotPasswordForm } from './ForgotPasswordForm';

/**
 * ADR-007 regression coverage — the actual bug: on a non-ok response,
 * `res.json()` was called with no fallback, so a non-JSON error body (a
 * proxy timeout page, an empty body) threw and fell into the outer catch,
 * showing "Could not reach the server" even though the server DID respond,
 * just with something this form's request itself failed to parse.
 */
describe('ForgotPasswordForm', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  function fillAndSubmit() {
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));
  }

  it('shows the real backend message on a non-ok JSON response', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ message: 'Too many requests. Try again later.' }),
    });
    render(<ForgotPasswordForm />);

    fillAndSubmit();

    expect(
      await screen.findByText('Too many requests. Try again later.'),
    ).toBeInTheDocument();
  });

  it('falls back to a generic message instead of crashing when the error body is not valid JSON', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => {
        throw new SyntaxError('Unexpected end of JSON input');
      },
    });
    render(<ForgotPasswordForm />);

    fillAndSubmit();

    expect(
      await screen.findByText('Something went wrong. Please try again.'),
    ).toBeInTheDocument();
  });

  it('shows a network-failure message when the request itself throws', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    render(<ForgotPasswordForm />);

    fillAndSubmit();

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });

  it('shows the confirmation message on success', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) });
    render(<ForgotPasswordForm />);

    fillAndSubmit();

    expect(
      await screen.findByText(/a reset link has been sent/i),
    ).toBeInTheDocument();
  });
});
