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

  it('opens the gateway checkout URL in a new tab, then refreshes the summary (twice, to catch a webhook that lands late) once that tab closes', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ checkoutUrl: 'https://pay.example/gw-1' }),
    });
    // A plain object stand-in for the Window popup reference — only `closed`
    // is actually read by the component's poll loop. Kept as its own mutable
    // type (not `Window`, whose `closed` is declared read-only) so the test
    // can flip it below; only cast to `Window` where mockReturnValue needs it.
    const popup: { closed: boolean } = { closed: false };
    const openMock = jest.spyOn(window, 'open').mockReturnValue(popup as Window);
    jest.useFakeTimers();
    try {
      renderModal();
      fireEvent.click(screen.getByRole('button', { name: /Deposit \$25/ }));
      await waitFor(() =>
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/wallet/deposit',
          expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({ amountCents: 2500 }),
          }),
        ),
      );
      // Lets the fetch promise above actually resolve and the component
      // reach window.open() before fake timers start driving the poll loop.
      await jest.advanceTimersByTimeAsync(0);
      expect(openMock).toHaveBeenCalledWith('https://pay.example/gw-1', '_blank');
      expect(onDeposited).not.toHaveBeenCalled(); // not yet — the popup is still open

      popup.closed = true;
      await jest.advanceTimersByTimeAsync(1000); // the 1s poll interval notices it closed
      expect(onDeposited).toHaveBeenCalledTimes(1);

      await jest.advanceTimersByTimeAsync(3000); // the delayed second refresh, for a late webhook
      expect(onDeposited).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
      openMock.mockRestore();
    }
  });

  it('falls back to a same-tab redirect when the popup is blocked', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ checkoutUrl: 'https://pay.example/gw-1' }),
    });
    const openMock = jest.spyOn(window, 'open').mockReturnValue(null);
    // jsdom's window.location is spec-Unforgeable (can't be swapped out or
    // spied on, even in current jsdom), so the actual navigation isn't
    // directly observable — confirming window.open was tried and rejected
    // (returned null) is the closest equivalent short of that.
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Deposit \$25/ }));

    await waitFor(() => expect(openMock).toHaveBeenCalled());
    openMock.mockRestore();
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
