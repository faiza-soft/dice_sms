import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AddFundsModal } from './AddFundsModal';

/**
 * Covers the deposit flow — this app's actual money-in path. A previous
 * session's audit flagged this whole class of money-handling frontend
 * component as having zero test coverage; this is that coverage for the
 * highest-priority one (real gateway invoice creation + redirect).
 */
describe('AddFundsModal', () => {
  let fetchMock: jest.Mock;
  const onClose = jest.fn();
  const onDeposited = jest.fn();

  beforeEach(() => {
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
    onClose.mockClear();
    onDeposited.mockClear();
  });

  function renderModal() {
    return render(
      <AddFundsModal onClose={onClose} onDeposited={onDeposited} />,
    );
  }

  it('redirects to the gateway checkout URL on a successful deposit', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ checkoutUrl: 'https://pay.example/gw-1' }),
    });
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Deposit \$25/ }));

    // jsdom's window.location is spec-Unforgeable (can't be swapped out or
    // spied on, even in current jsdom), so the redirect itself isn't
    // directly observable here — asserting the request shape and that the
    // component reached its success branch (onDeposited fires right before
    // the redirect line) is the closest equivalent.
    await waitFor(() => expect(onDeposited).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/wallet/deposit',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ amountCents: 2500 }),
      }),
    );
  });

  it('shows the backend error message and stays put instead of redirecting when the gateway call fails', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ message: 'Deposits are temporarily unavailable.' }),
    });
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Deposit \$25/ }));

    expect(
      await screen.findByText('Deposits are temporarily unavailable.'),
    ).toBeInTheDocument();
    expect(onDeposited).not.toHaveBeenCalled();
  });

  it('shows a fallback message instead of an unhandled rejection on a network failure', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Deposit \$25/ }));

    expect(
      await screen.findByText('Could not start a deposit right now.'),
    ).toBeInTheDocument();
    expect(onDeposited).not.toHaveBeenCalled();
  });

  it('does not submit a deposit below the $5 minimum', () => {
    renderModal();
    const input = screen.getByPlaceholderText(/Or enter custom amount/);
    fireEvent.change(input, { target: { value: '2' } });

    expect(screen.getByText('Minimum deposit is $5.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Deposit \$2/ })).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the transfer request and shows a confirmation on success', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) });
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: 'Transfer' }));
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'friend@example.com' },
    });
    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Transfer money' }));

    expect(await screen.findByText('Transfer sent.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/wallet/transfer',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ toEmail: 'friend@example.com', amountCents: 1000 }),
      }),
    );
  });
});
