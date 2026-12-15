import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AddFundsModal } from './AddFundsModal';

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

const CHECKOUT_URL = 'https://pay.cryptomus.com/pay/abc';

/** This app's money-in path: start a Cryptomus checkout, then report what the server says about it. */
describe('AddFundsModal', () => {
  let openMock: jest.SpyInstance;
  let popup: MockPopup;
  let fetchMock: jest.Mock;
  let available: boolean;
  let depositStatus: string;
  let depositResponse: () => Promise<unknown>;
  const onClose = jest.fn();
  const onDeposited = jest.fn();

  beforeEach(() => {
    onClose.mockClear();
    onDeposited.mockClear();
    available = true;
    depositStatus = 'WAITING';
    depositResponse = async () => ({
      ok: true,
      json: async () => ({ depositId: 'dep-1', checkoutUrl: CHECKOUT_URL }),
    });
    fetchMock = jest.fn((url: string) => {
      if (url === '/api/wallet/deposit-options') {
        return Promise.resolve({ ok: true, json: async () => ({ available }) });
      }
      if (url === '/api/wallet/deposit') return depositResponse();
      return Promise.resolve({ ok: true, json: async () => ({
          id: 'dep-1',
          status: depositStatus,
          creditedAmountCents: depositStatus === 'FINISHED' ? 2450 : null,
        }),
      });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
    popup = makeMockPopup();
    openMock = jest.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
  });

  afterEach(() => {
    openMock.mockRestore();
  });

  async function startDeposit() {
    render(<AddFundsModal onClose={onClose} onDeposited={onDeposited} />);
    fireEvent.click(await screen.findByRole('button', { name: /Deposit \$25/ }));
  }

  it('opens a blank tab inside the click, then points it at the checkout', async () => {
    await startDeposit();

    expect(openMock).toHaveBeenCalledWith('', '_blank');
    await waitFor(() => expect(popup.location.href).toBe(CHECKOUT_URL));
    expect(screen.getByText('Waiting for your payment')).toBeInTheDocument();
  });

  it('does not claim success when the checkout tab closes — only when the server says FINISHED', async () => {
    jest.useFakeTimers();
    try {
      await startDeposit();
      await screen.findByText('Waiting for your payment');

      popup.closed = true;
      await act(() => jest.advanceTimersByTimeAsync(5000));
      expect(screen.getByText('Waiting for your payment')).toBeInTheDocument();
      expect(onDeposited).not.toHaveBeenCalled();

      depositStatus = 'FINISHED';
      await act(() => jest.advanceTimersByTimeAsync(5000));
      expect(screen.getByText('Added to your balance')).toBeInTheDocument();
      expect(screen.getByText('$24.50')).toBeInTheDocument();
      expect(onDeposited).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('offers a checkout link when the popup is blocked', async () => {
    openMock.mockReturnValue(null);
    await startDeposit();

    expect(await screen.findByRole('link', { name: 'Open checkout' })).toHaveAttribute('href', CHECKOUT_URL);
  });

  it('shows the backend error and closes the blank tab when the deposit cannot start', async () => {
    depositResponse = async () => ({
      ok: false,
      json: async () => ({ message: 'Could not start a deposit right now. Please try again in a few minutes.' }),
    });
    await startDeposit();

    expect(await screen.findByText(/Please try again in a few minutes/)).toBeInTheDocument();
    expect(popup.close).toHaveBeenCalled();
  });

  it('shows a fallback message on a network failure', async () => {
    depositResponse = () => Promise.reject(new Error('network down'));
    await startDeposit();

    expect(await screen.findByText('Could not start a deposit right now.')).toBeInTheDocument();
  });

  it('shows no deposit form while Cryptomus is off', async () => {
    available = false;
    render(<AddFundsModal onClose={onClose} onDeposited={onDeposited} />);

    expect(await screen.findByText('Deposits are temporarily unavailable')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Deposit \$/ })).not.toBeInTheDocument();
  });

  it('does not submit a deposit below the $5 minimum', async () => {
    render(<AddFundsModal onClose={onClose} onDeposited={onDeposited} />);
    fireEvent.change(await screen.findByPlaceholderText(/Or enter custom amount/), { target: { value: '2' } });

    expect(screen.getByText('Minimum deposit is $5.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Deposit \$2/ })).toBeDisabled();
  });
});
