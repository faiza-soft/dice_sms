import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import toast from 'react-hot-toast';
import { RentNumberModal } from './RentNumberModal';
import { useRentalsStore } from '@/stores/rentalsStore';
import type { ServiceOption } from '@/lib/dashboardFormat';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { error: jest.fn(), success: jest.fn(), loading: jest.fn() },
}));

/**
 * Covers handleRent() — this app's actual charge-triggering action (one
 * real POST /rentals per selected service). A previous session's audit
 * flagged the whole class of money-handling frontend component as having
 * zero test coverage; this is that coverage for the rent flow.
 *
 * Most cases open the modal with initialServiceCode="wa" (a pre-selected
 * service) instead of interacting with the react-select multi-select control —
 * exercising handleRent()'s own logic doesn't require picking a service, and
 * driving react-select's menu through fireEvent is unrelated, brittle surface
 * area this suite doesn't need. The modal starts with nothing selected.
 */
describe('RentNumberModal', () => {
  const services: ServiceOption[] = [
    { code: 'wa', name: 'WhatsApp', priceCents: 150, rentMinutes: 7 },
    { code: 'tg', name: 'Telegram', priceCents: 100, ltrDailyPriceCents: 50, rentMinutes: 7 },
  ];

  let fetchMock: jest.Mock;
  const onClose = jest.fn();

  beforeEach(() => {
    onClose.mockClear();
    (toast.error as jest.Mock).mockClear();
    useRentalsStore.setState({ rentals: [] });
    fetchMock = jest.fn((url: string) => {
      // Every GET this component fires on mount (wallet refresh, bookmarks,
      // country list) — none of them matter to handleRent()'s own logic,
      // so they all get an inert "nothing here" response.
      if (typeof url === 'string' && url.startsWith('/api/')) {
        return Promise.resolve({ ok: false, json: async () => ({}) });
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  function renderModal() {
    return render(<RentNumberModal services={services} initialServiceCode="wa" onClose={onClose} />);
  }

  it('starts with no website selected: the button is disabled and the placeholder shows', () => {
    render(<RentNumberModal services={services} onClose={onClose} />);

    expect(screen.getByRole('button', { name: /Get Number/ })).toBeDisabled();
    expect(screen.getByText('Select a website or service...')).toBeInTheDocument();
  });

  function mockRentalsPost(handler: (body: unknown) => { ok: boolean; json: () => Promise<unknown> }) {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === '/api/rentals' && init?.method === 'POST') {
        return Promise.resolve(handler(JSON.parse(init.body as string)));
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
  }

  it('POSTs the pre-selected service and closes the modal on success', async () => {
    mockRentalsPost(() => ({ ok: true, json: async () => ({ id: 'rental-1' }) }));
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/rentals',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ serviceCode: 'wa' }),
      }),
    );
  });

  it('shows the backend error message via a toast and keeps the modal open when the rental fails', async () => {
    mockRentalsPost(() => ({ ok: false, json: async () => ({ message: 'Not enough balance.' }) }));
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Not enough balance.'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('maps a raw backend error code to a human message instead of showing the code itself', async () => {
    // RentalError defaults its message to the bare code string when no
    // explicit human message is passed at the throw site — this is what a
    // real NOT_ENOUGH_BALANCE failure actually looks like on the wire.
    mockRentalsPost(() => ({
      ok: false,
      json: async () => ({ code: 'NOT_ENOUGH_BALANCE', message: 'NOT_ENOUGH_BALANCE' }),
    }));
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Not enough balance'));
  });

  it('shows a network-error message via a toast instead of an unhandled rejection when the rental request throws', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === '/api/rentals' && init?.method === 'POST') {
        return Promise.reject(new Error('network down'));
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not reach the server. Please try again.'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('re-enables the submit button after a failure instead of leaving it stuck on "Renting…"', async () => {
    mockRentalsPost(() => ({ ok: false, json: async () => ({ message: 'Not enough balance.' }) }));
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());

    expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled();
  });
});
