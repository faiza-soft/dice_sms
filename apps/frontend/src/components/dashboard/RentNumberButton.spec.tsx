import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RentNumberButton } from './RentNumberButton';

const mockReplace = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => '/dashboard',
  useSearchParams: () => new URLSearchParams('service=facebook'),
}));

describe('RentNumberButton', () => {
  const facebookService = { code: 'facebook', name: 'Facebook', priceCents: 19, rentMinutes: 7 };

  beforeEach(() => {
    mockReplace.mockClear();
    // The deep-link preselect resolves via GET /api/services/facebook (see
    // services.service.ts's findByCode()) — everything else this component's
    // modal fires on mount (wallet refresh, bookmarks, service search) is
    // irrelevant here and gets an inert "nothing here" response.
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn((url: string) => {
      if (url === '/api/services/facebook') {
        return Promise.resolve({ ok: true, json: async () => facebookService });
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });
  });

  it('does not render the modal until clicked', () => {
    render(<RentNumberButton />);

    expect(screen.queryByText('Get a Verification Number')).not.toBeInTheDocument();
  });

  it('opens the modal on click', () => {
    render(<RentNumberButton />);

    fireEvent.click(screen.getByRole('button', { name: /Rent Number/ }));

    expect(screen.getByText('Get a Verification Number')).toBeInTheDocument();
  });

  it('opens the modal immediately when autoOpen is set (a ?service= deep link)', async () => {
    render(<RentNumberButton autoOpen initialServiceCode="facebook" />);

    expect(screen.getByText('Get a Verification Number')).toBeInTheDocument();
    // The deep-linked service really is preselected on this one auto-opened
    // instance, once its own GET /api/services/facebook resolves.
    await waitFor(() => expect(screen.queryByText('Select a website or service...')).not.toBeInTheDocument());
  });

  it('strips the ?service= param from the URL right after consuming the deep link, so a refresh does not replay it', () => {
    render(<RentNumberButton autoOpen initialServiceCode="facebook" />);

    expect(mockReplace).toHaveBeenCalledWith('/dashboard');
  });

  it('a manual "Rent Number" click after the deep-link modal is closed starts blank, not re-showing the stale service', () => {
    render(<RentNumberButton autoOpen initialServiceCode="facebook" />);

    fireEvent.click(screen.getByLabelText('Close'));
    fireEvent.click(screen.getByRole('button', { name: /Rent Number/ }));

    expect(screen.getByText('Get a Verification Number')).toBeInTheDocument();
    expect(screen.getByText('Select a website or service...')).toBeInTheDocument();
  });
});
