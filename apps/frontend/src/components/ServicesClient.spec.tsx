import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ServicesClient } from './ServicesClient';
import type { BrowseService } from './ServicesClient';

const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  usePathname: () => '/services',
}));

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { error: jest.fn(), success: jest.fn(), loading: jest.fn() },
}));

const service: BrowseService = {
  code: 'craigslist',
  name: 'Craigslist',
  category: 'Marketplace',
  priceCents: 10,
  ltrDailyPriceCents: 500,
  multipleSms: false,
  rentMinutes: 7,
  totalRentals: 100,
  successRatePercent: 95,
  popular: false,
  availableStock: 10,
};

/**
 * "Rent" used to fire its own direct POST /rentals (ADR-007 covered that
 * path's error handling) — it now just opens RentNumberModal instead,
 * pre-selected with this card's own service, so the State/price-option
 * picker and Service.familyKey variants (previously unreachable from this
 * page — a family member other than the collapsed primary had no way to
 * ever be rented here) come from the one real implementation instead of a
 * second parallel one. RentNumberModal's own spec already covers its
 * network-failure/error/success handling in detail; these tests only
 * cover what's specific to this page: opening it with the right service
 * and the right term.
 */
describe('ServicesClient', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockPush.mockClear();
    fetchMock = jest.fn((url: string) => {
      if (url === '/api/services/craigslist') {
        return Promise.resolve({ ok: true, json: async () => service });
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  function render_(tabKey: 'short' | 'long' = 'short') {
    return render(
      <ServicesClient
        initialHistory={{ items: [service], total: 1, page: 1, limit: 24, pageCount: 1 }}
        initialTabKey={tabKey}
        initialSearch=""
      />,
    );
  }

  it('opens RentNumberModal pre-selected with this card\'s service instead of renting directly', async () => {
    render_();

    fireEvent.click(screen.getByRole('button', { name: 'Rent' }));

    expect(screen.getByText('Get a Verification Number')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled());
    // Confirms the deep-link resolved to the right service, not a network
    // call to the old direct-rent endpoint.
    expect(fetchMock).toHaveBeenCalledWith('/api/services/craigslist', expect.anything());
  });

  it('opens straight into Long Term Rental when the Long-term rentals tab is active', async () => {
    render_('long');

    fireEvent.click(screen.getByRole('button', { name: 'Rent' }));

    await waitFor(() => expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled());
    expect(screen.getByRole('button', { name: 'Long Term Rental' })).toHaveClass('bg-indigo-600');
  });

  it('closes the modal without navigating when cancelled', async () => {
    render_();

    fireEvent.click(screen.getByRole('button', { name: 'Rent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByText('Get a Verification Number')).not.toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('navigates to /rentals once a rental actually goes through', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === '/api/services/craigslist') {
        return Promise.resolve({ ok: true, json: async () => service });
      }
      if (url === '/api/rentals' && init?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ id: 'rental-1' }) });
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
    render_();

    fireEvent.click(screen.getByRole('button', { name: 'Rent' }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/rentals'));
  });
});
