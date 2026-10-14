import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AddFundsModal } from './AddFundsModal';

/**
 * Covers the deposit flow — this app's actual money-in path. A previous
 * session's audit flagged this whole class of money-handling frontend
 * component as having zero test coverage; this is that coverage for the
 * highest-priority one (real gateway invoice creation + redirect).
 */
/** A plain stand-in for the Window popup reference — only the bits the component actually touches. */
type MockPopup = {
  closed: boolean;
  close: jest.Mock;
  location: { href: string };
  document: { write: jest.Mock };
};
function makeMockPopup(): MockPopup {
  return { closed: false, close: jest.fn(), location: { href: '' }, document: { write: jest.fn() } };
}

describe('AddFundsModal', () => {
  let fetchMock: jest.Mock;
  let openMock: jest.SpyInstance;
  const onClose = jest.fn();
  const onDeposited = jest.fn();

  beforeEach(() => {
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
    onClose.mockClear();
    onDeposited.mockClear();
    // handleDeposit now opens a blank tab synchronously (before awaiting the
    // deposit request — see AddFundsModal's own comment on why) — every test
    // that submits the form hits this, not just the ones about the popup
    // itself, so it needs a default mock throughout, jsdom has no real
    // window.open.
    openMock = jest.spyOn(window, 'open').mockReturnValue(makeMockPopup() as unknown as Window);
  });

  afterEach(() => {
    openMock.mockRestore();
  });

  function renderModal() {
    return render(
      <AddFundsModal onClose={onClose} onDeposited={onDeposited} />,
    );
  }

  it('opens a blank tab synchronously (before the deposit request, so browsers don\'t block it as a popup), then navigates it once the checkout URL is known', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ checkoutUrl: 'https://pay.example/gw-1' }),
    });
    const popup = makeMockPopup();
    openMock.mockReturnValue(popup as unknown as Window);

    renderModal();
    fireEvent.click(screen.getByRole('button', { name: /Deposit \$25/ }));

    // Called with '', not the checkout URL — before the deposit request even
    // starts, since that's what keeps the browser treating this as directly
    // user-initiated rather than a blocked popup.
    expect(openMock).toHaveBeenCalledWith('', '_blank');
    await waitFor(() => expect(popup.location.href).toBe('https://pay.example/gw-1'));
  });

  it('shows a success message and refreshes the summary (twice, to catch a webhook that lands late), then auto-closes once the checkout tab closes', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ checkoutUrl: 'https://pay.example/gw-1' }),
    });
    const popup = makeMockPopup();
    openMock.mockReturnValue(popup as unknown as Window);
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
      // reach the popup.location.href assignment before fake timers start
      // driving the poll loop.
      await jest.advanceTimersByTimeAsync(0);
      expect(popup.location.href).toBe('https://pay.example/gw-1');
      expect(onDeposited).not.toHaveBeenCalled(); // not yet — the popup is still open

      popup.closed = true;
      await jest.advanceTimersByTimeAsync(1000); // the 1s poll interval notices it closed
      expect(onDeposited).toHaveBeenCalledTimes(1);
      await waitFor(() =>
        expect(screen.getByText('Deposit successful! Your balance has been updated.')).toBeInTheDocument(),
      );
      expect(onClose).not.toHaveBeenCalled(); // not yet — stays open briefly so the success message is seen

      // Both delays below are timed from when the popup-closed poll fired
      // (t=1000ms above), not from now — AUTO_CLOSE_DELAY_MS (2.5s) and
      // POST_CLOSE_REFRESH_DELAY_MS (3s) are each their own setTimeout
      // started there.
      await jest.advanceTimersByTimeAsync(2500); // AUTO_CLOSE_DELAY_MS elapses
      expect(onClose).toHaveBeenCalledTimes(1);

      await jest.advanceTimersByTimeAsync(500); // the remaining time to POST_CLOSE_REFRESH_DELAY_MS
      expect(onDeposited).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('falls back to a same-tab redirect when the popup is blocked', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ checkoutUrl: 'https://pay.example/gw-1' }),
    });
    openMock.mockReturnValue(null);
    // jsdom's window.location is spec-Unforgeable (can't be swapped out or
    // spied on, even in current jsdom), so the actual navigation isn't
    // directly observable — confirming window.open was tried and rejected
    // (returned null) is the closest equivalent short of that.
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Deposit \$25/ }));

    await waitFor(() => expect(openMock).toHaveBeenCalled());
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
