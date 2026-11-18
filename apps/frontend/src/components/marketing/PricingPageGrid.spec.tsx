import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PricingPageGrid } from './PricingPageGrid';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

/**
 * Covers the bug this file's own onSuccess prop fixed: a successful rent
 * from this public page (not the Dashboard) used to just close the modal,
 * leaving the user on /pricing with no visible confirmation anywhere — the
 * new rental only shows up on the Dashboard's Active Rentals table.
 */
describe('PricingPageGrid', () => {
  const services = [{ code: 'facebook', name: 'Facebook', category: 'Social', priceCents: 19, rentMinutes: 7 }];

  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockPush.mockClear();
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (url === '/api/me') return Promise.resolve({ ok: true, json: async () => ({ id: 'user-1' }) });
      if (url === '/api/rentals' && init?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ id: 'rental-1' }) });
      }
      // RentNumberModal's own deep-link preselect (GET /api/services/facebook
      // — see services.service.ts's findByCode()), resolved asynchronously.
      if (url === '/api/services/facebook') {
        return Promise.resolve({ ok: true, json: async () => services[0] });
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('redirects a logged-in user to /dashboard after a successful rent', async () => {
    render(<PricingPageGrid services={services} />);

    // loggedIn resolves asynchronously from the /api/me check in an effect.
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/me', expect.anything()));

    fireEvent.click(await screen.findByRole('button', { name: /Facebook/ }));
    // The modal's preselected service resolves asynchronously now too (the
    // submit button starts disabled until GET /api/services/facebook lands).
    await waitFor(() => expect(screen.getByRole('button', { name: /Get Number/ })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: /Get Number/ }));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard'));
  });

  it('sends a logged-out user to login with a ?service= deep link instead of opening the modal', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/me') return Promise.resolve({ ok: false, json: async () => ({}) });
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
    render(<PricingPageGrid services={services} />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/me', expect.anything()));
    fireEvent.click(await screen.findByRole('button', { name: /Facebook/ }));

    expect(mockPush).toHaveBeenCalledWith(expect.stringContaining('/login?redirect='));
    expect(screen.queryByText('Get a Verification Number')).not.toBeInTheDocument();
  });
});

/**
 * Service.familyKey grouping (ServicesService.collapseFamilies) — the
 * variant choice itself lives inside RentNumberModal now (its Price
 * section, alongside the per-provider/area-code choice), not a separate
 * picker here. This card just shows the "From" price/options-count hint
 * and otherwise behaves exactly like an ungrouped card: click opens
 * RentNumberModal pre-selected with the card's own (primary) code.
 */
describe('PricingPageGrid — grouped (familyKey) card', () => {
  const groupedService = {
    code: 'facebook',
    name: 'Facebook',
    category: 'Social',
    priceCents: 19,
    rentMinutes: 7,
    variants: [
      { code: 'facebook', name: 'Facebook', priceCents: 19 },
      { code: 'facebook-m-0521', name: 'Facebook-M', priceCents: 19 },
      { code: 'facebook-0544', name: 'Facebook新', priceCents: 31 },
    ],
  };

  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockPush.mockClear();
    fetchMock = jest.fn((url: string) => {
      if (url === '/api/me') return Promise.resolve({ ok: false, json: async () => ({}) });
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('shows a "From" price and an options count for a grouped card', () => {
    render(<PricingPageGrid services={[groupedService]} />);

    expect(screen.getByText('From $0.19')).toBeInTheDocument();
    expect(screen.getByText('3 options')).toBeInTheDocument();
  });

  it('prefers the real priceOptionCount over variants.length when a member carries more than one provider', () => {
    render(<PricingPageGrid services={[{ ...groupedService, priceOptionCount: 4 }]} />);

    expect(screen.getByText('4 options')).toBeInTheDocument();
    expect(screen.queryByText('3 options')).not.toBeInTheDocument();
  });

  it("clicking it proceeds with the card's own (primary) code, same as an ungrouped card", async () => {
    render(<PricingPageGrid services={[groupedService]} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/me', expect.anything()));

    fireEvent.click(await screen.findByRole('button', { name: /Facebook/ }));

    expect(mockPush).toHaveBeenCalledWith(expect.stringContaining('service%3Dfacebook'));
  });
});
