import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ServicesClient } from './ServicesClient';
import type { BrowseService } from './ServicesClient';

const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  usePathname: () => '/services',
}));

const service: BrowseService = {
  code: 'craigslist',
  name: 'Craigslist',
  category: 'Marketplace',
  priceCents: 10,
  ltrDailyPriceCents: null,
  multipleSms: false,
  rentMinutes: 7,
  totalRentals: 100,
  successRatePercent: 95,
  popular: false,
  availableStock: 10,
};

/**
 * ADR-007 regression coverage — the actual bug: handleRent() (this app's
 * primary paid conversion action) was try{...}finally{...} with no catch —
 * a network failure was an unhandled rejection and the user saw the button
 * silently reset with zero explanation why the rental didn't happen.
 */
describe('ServicesClient', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockPush.mockClear();
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  function render_() {
    return render(
      <ServicesClient
        initialHistory={{ items: [service], total: 1, page: 1, limit: 24, pageCount: 1 }}
        initialTabKey="short"
        initialSearch=""
      />,
    );
  }

  it('shows a network-failure message instead of an unhandled rejection when renting fails over the network', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    render_();

    fireEvent.click(screen.getByRole('button', { name: 'Rent' }));

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('shows the real backend message on a non-ok response', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ message: 'Not enough balance.' }),
    });
    render_();

    fireEvent.click(screen.getByRole('button', { name: 'Rent' }));

    expect(await screen.findByText('Not enough balance.')).toBeInTheDocument();
  });

  it('falls back to a generic message instead of crashing when the error body is not valid JSON', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => {
        throw new SyntaxError('Unexpected end of JSON input');
      },
    });
    render_();

    fireEvent.click(screen.getByRole('button', { name: 'Rent' }));

    expect(
      await screen.findByText('Could not rent a number right now.'),
    ).toBeInTheDocument();
  });

  it('navigates to /rentals on success', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 'rental-1' }) });
    render_();

    fireEvent.click(screen.getByRole('button', { name: 'Rent' }));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/rentals'));
  });
});
