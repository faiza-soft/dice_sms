import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import toast from 'react-hot-toast';
import { RentNumberModal } from './RentNumberModal';
import { useRentalsStore } from '@/stores/rentalsStore';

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
 * service, resolved via GET /api/services/wa — see services.service.ts's
 * findByCode()) instead of interacting with the react-select dropdown
 * control — exercising handleRent()'s own logic doesn't require picking a
 * service, and driving react-select's menu through fireEvent is unrelated,
 * brittle surface area this suite doesn't need. The modal starts with
 * nothing selected.
 */
describe('RentNumberModal', () => {
  const waService = { code: 'wa', name: 'WhatsApp', priceCents: 150, rentMinutes: 7 };

  let fetchMock: jest.Mock;
  const onClose = jest.fn();

  beforeEach(() => {
    onClose.mockClear();
    (toast.error as jest.Mock).mockClear();
    useRentalsStore.setState({ rentals: [] });
    fetchMock = jest.fn((url: string) => {
      // The deep-link preselect's own lookup — every other GET this
      // component fires on mount (wallet refresh, bookmarks, service
      // search/pagination, country list) is irrelevant to handleRent()'s
      // own logic, so they all get an inert "nothing here" response.
      if (url === '/api/services/wa') {
        return Promise.resolve({ ok: true, json: async () => waService });
      }
      if (typeof url === 'string' && url.startsWith('/api/')) {
        return Promise.resolve({ ok: false, json: async () => ({}) });
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  function renderModal() {
    return render(<RentNumberModal initialServiceCode="wa" onClose={onClose} />);
  }

  it('starts with no website selected: the button is disabled and the placeholder shows', () => {
    render(<RentNumberModal onClose={onClose} />);

    expect(screen.getByRole('button', { name: /Get Number/ })).toBeDisabled();
    expect(screen.getByText('Select a website or service...')).toBeInTheDocument();
  });

  function mockRentalsPost(handler: (body: unknown) => { ok: boolean; json: () => Promise<unknown> }) {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === '/api/rentals' && init?.method === 'POST') {
        return Promise.resolve(handler(JSON.parse(init.body as string)));
      }
      if (url === '/api/services/wa') {
        return Promise.resolve({ ok: true, json: async () => waService });
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
  }

  // The deep-link preselect now resolves asynchronously (GET /api/services/wa
  // — see services.service.ts's findByCode()), where it used to be set
  // synchronously from a local prop — every test below waits for the submit
  // button to actually enable before clicking it.
  async function clickGetNumber() {
    await waitFor(() => expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));
  }

  it('POSTs the pre-selected service and closes the modal on success', async () => {
    mockRentalsPost(() => ({ ok: true, json: async () => ({ id: 'rental-1' }) }));
    renderModal();

    await clickGetNumber();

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

    await clickGetNumber();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Not enough balance.', expect.anything()));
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

    await clickGetNumber();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Not enough balance', expect.anything()));
  });

  it('shows a network-error message via a toast instead of an unhandled rejection when the rental request throws', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === '/api/rentals' && init?.method === 'POST') {
        return Promise.reject(new Error('network down'));
      }
      if (url === '/api/services/wa') {
        return Promise.resolve({ ok: true, json: async () => waService });
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
    renderModal();

    await clickGetNumber();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Could not reach the server. Please try again.', expect.anything()),
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it('re-enables the submit button after a failure instead of leaving it stuck on "Renting…"', async () => {
    mockRentalsPost(() => ({ ok: false, json: async () => ({ message: 'Not enough balance.' }) }));
    renderModal();

    await clickGetNumber();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());

    expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled();
  });
});
