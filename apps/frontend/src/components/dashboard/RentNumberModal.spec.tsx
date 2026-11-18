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

  /**
   * GET /services/:code/price-options' flat, unlabelled price list (see
   * ServicesService.getFamilyPriceOptions) — spans the whole family (every
   * real Service sharing a familyKey, e.g. Facebook / Facebook-M), each
   * row a plain (serviceCode, providerAccountId) pair with no name shown
   * anywhere. Each test here sets up that endpoint explicitly;
   * mockRentalsPost's own default ("ok: false" for anything unmatched)
   * would otherwise make priceOptions resolve to [] and hide every branch
   * below, same as a service with only one active price option.
   */
  describe('price-options (area-code + family price list)', () => {
    function mockRentalsPostWithPriceOptions(
      priceOptions: unknown[],
      handler: (body: unknown) => { ok: boolean; json: () => Promise<unknown> },
    ) {
      fetchMock.mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/rentals' && init?.method === 'POST') {
          return Promise.resolve(handler(JSON.parse(init.body as string)));
        }
        if (url === '/api/services/wa') {
          return Promise.resolve({ ok: true, json: async () => waService });
        }
        if (url === '/api/services/wa/price-options') {
          return Promise.resolve({ ok: true, json: async () => priceOptions });
        }
        return Promise.resolve({ ok: false, json: async () => ({}) });
      });
    }

    it('shows a State picker and pins the area-code-capable row once a state is chosen', async () => {
      mockRentalsPostWithPriceOptions(
        [
          { serviceCode: 'wa', providerAccountId: 'acc-durian', priceCents: 14, stockCount: null, supportsAreaCode: false, successRatePercent: null },
          { serviceCode: 'wa', providerAccountId: 'acc-tellabot', priceCents: 28, stockCount: 50, supportsAreaCode: true, successRatePercent: null },
        ],
        () => ({ ok: true, json: async () => ({ id: 'rental-1' }) }),
      );
      renderModal();
      await waitFor(() => expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled());

      await waitFor(() => expect(screen.getByText('State (optional)')).toBeInTheDocument());
      fireEvent.change(screen.getByRole('combobox', { name: 'State (optional)' }), { target: { value: '212' } });
      fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/rentals',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ serviceCode: 'wa', providerAccountId: 'acc-tellabot', areaCode: '212' }),
        }),
      );
    });

    it('shows a flat, unlabelled price list and pins whichever row the customer picks', async () => {
      mockRentalsPostWithPriceOptions(
        [
          { serviceCode: 'wa', providerAccountId: 'acc-durian', priceCents: 14, stockCount: null, supportsAreaCode: false, successRatePercent: null },
          { serviceCode: 'wa', providerAccountId: 'acc-tellabot', priceCents: 28, stockCount: 50, supportsAreaCode: true, successRatePercent: null },
        ],
        () => ({ ok: true, json: async () => ({ id: 'rental-1' }) }),
      );
      renderModal();
      await waitFor(() => expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled());

      // No service/provider name anywhere, and no "Option N" label either
      // — just the bare price.
      await waitFor(() => expect(screen.getByText('$0.28')).toBeInTheDocument());
      expect(screen.queryByText(/Tellabot/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Durian/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByText('$0.28'));
      fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/rentals',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ serviceCode: 'wa', providerAccountId: 'acc-tellabot' }),
        }),
      );
    });

    it('never shows the success rate alongside the price — just the bare amount', async () => {
      mockRentalsPostWithPriceOptions(
        [
          { serviceCode: 'wa', providerAccountId: 'acc-durian', priceCents: 14, stockCount: null, supportsAreaCode: false, successRatePercent: 75 },
          { serviceCode: 'wa', providerAccountId: 'acc-tellabot', priceCents: 28, stockCount: 50, supportsAreaCode: true, successRatePercent: null },
        ],
        () => ({ ok: true, json: async () => ({ id: 'rental-1' }) }),
      );
      renderModal();
      await waitFor(() => expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled());

      // $0.14 is the default-selected (cheapest) row, so it also appears in
      // the summary box — check the $0.28 row instead to avoid that
      // unrelated duplicate.
      await waitFor(() => expect(screen.getByText('$0.28')).toBeInTheDocument());
      expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    });

    it('hides both the State picker and the price list when only one option is active', async () => {
      mockRentalsPostWithPriceOptions(
        [{ serviceCode: 'wa', providerAccountId: 'acc-durian', priceCents: 14, stockCount: null, supportsAreaCode: false, successRatePercent: null }],
        () => ({ ok: true, json: async () => ({ id: 'rental-1' }) }),
      );
      renderModal();
      await clickGetNumber();

      await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/services/wa/price-options', expect.anything()));
      expect(screen.queryByText('State (optional)')).not.toBeInTheDocument();
      expect(screen.queryByText('Price')).not.toBeInTheDocument();
    });

    it("includes a family sibling's own rows in the same flat list, and submits that sibling's own serviceCode when picked", async () => {
      mockRentalsPostWithPriceOptions(
        [
          { serviceCode: 'wa', providerAccountId: 'acc-durian', priceCents: 150, stockCount: null, supportsAreaCode: false, successRatePercent: null },
          { serviceCode: 'wa-business', providerAccountId: 'acc-durian', priceCents: 220, stockCount: null, supportsAreaCode: false, successRatePercent: null },
        ],
        () => ({ ok: true, json: async () => ({ id: 'rental-1' }) }),
      );
      renderModal();
      await waitFor(() => expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled());
      await waitFor(() => expect(screen.getByText('$2.20')).toBeInTheDocument());

      fireEvent.click(screen.getByText('$2.20'));
      fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/rentals',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ serviceCode: 'wa-business', providerAccountId: 'acc-durian' }),
        }),
      );
    });

    it("shows the State picker for a sibling's area-code-capable row, and pins that sibling's own serviceCode when a state is picked", async () => {
      // Regression coverage: a family that's been migrated onto the "one
      // Service row per provider" convention (e.g. Facebook's Tell A Bot
      // mapping split into its own sibling row, grouped by familyKey) must
      // not lose its State picker just because the area-code-capable row
      // isn't the literal primary — reserveNumberFromPinnedProvider has no
      // such restriction, and priceOptions is already scoped to this one
      // family, so every row in it is a valid pin target.
      mockRentalsPostWithPriceOptions(
        [
          { serviceCode: 'wa', providerAccountId: 'acc-durian', priceCents: 150, stockCount: null, supportsAreaCode: false, successRatePercent: null },
          { serviceCode: 'wa-business', providerAccountId: 'acc-tellabot', priceCents: 220, stockCount: 10, supportsAreaCode: true, successRatePercent: null },
        ],
        () => ({ ok: true, json: async () => ({ id: 'rental-1' }) }),
      );
      renderModal();
      await waitFor(() => expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled());

      await waitFor(() => expect(screen.getByText('State (optional)')).toBeInTheDocument());
      fireEvent.change(screen.getByRole('combobox', { name: 'State (optional)' }), { target: { value: '212' } });
      fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/rentals',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ serviceCode: 'wa-business', providerAccountId: 'acc-tellabot', areaCode: '212' }),
        }),
      );
    });

    it('picking a state hides the price list and pins the primary service to its area-code-capable provider, ignoring any prior row choice', async () => {
      mockRentalsPostWithPriceOptions(
        // Pre-sorted cheapest-first, same as the real endpoint always
        // returns it — the component trusts that order rather than
        // re-sorting itself.
        [
          { serviceCode: 'wa', providerAccountId: 'acc-durian', priceCents: 150, stockCount: null, supportsAreaCode: false, successRatePercent: null },
          { serviceCode: 'wa', providerAccountId: 'acc-tellabot', priceCents: 160, stockCount: 50, supportsAreaCode: true, successRatePercent: null },
          { serviceCode: 'wa-business', providerAccountId: 'acc-durian', priceCents: 220, stockCount: null, supportsAreaCode: false, successRatePercent: null },
        ],
        () => ({ ok: true, json: async () => ({ id: 'rental-1' }) }),
      );
      renderModal();
      await waitFor(() => expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled());
      // Sorted cheapest-first across all three rows: $1.50 (wa/durian),
      // $1.60 (wa/tellabot), $2.20 (wa-business/durian).
      await waitFor(() => expect(screen.getByText('$2.20')).toBeInTheDocument());
      fireEvent.click(screen.getByText('$2.20'));

      fireEvent.change(screen.getByRole('combobox', { name: 'State (optional)' }), { target: { value: '212' } });

      expect(screen.queryByText('Price')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/rentals',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ serviceCode: 'wa', providerAccountId: 'acc-tellabot', areaCode: '212' }),
        }),
      );
    });
  });
});
