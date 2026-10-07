import { fireEvent, render, screen } from '@testing-library/react';
import { RentNumberButton } from './RentNumberButton';
import type { ServiceOption } from '@/lib/dashboardFormat';

const mockReplace = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => '/dashboard',
  useSearchParams: () => new URLSearchParams('service=facebook'),
}));

describe('RentNumberButton', () => {
  const services: ServiceOption[] = [
    { code: 'wa', name: 'WhatsApp', priceCents: 150, rentMinutes: 7 },
    { code: 'facebook', name: 'Facebook', priceCents: 19, rentMinutes: 7 },
  ];

  beforeEach(() => {
    mockReplace.mockClear();
    (global as unknown as { fetch: jest.Mock }).fetch = jest
      .fn()
      .mockResolvedValue({ ok: false, json: async () => ({}) });
  });

  it('does not render the modal until clicked', () => {
    render(<RentNumberButton services={services} />);

    expect(screen.queryByText('Get a Verification Number')).not.toBeInTheDocument();
  });

  it('opens the modal on click', () => {
    render(<RentNumberButton services={services} />);

    fireEvent.click(screen.getByRole('button', { name: /Rent Number/ }));

    expect(screen.getByText('Get a Verification Number')).toBeInTheDocument();
  });

  it('opens the modal immediately when autoOpen is set (a ?service= deep link)', () => {
    render(<RentNumberButton services={services} autoOpen initialServiceCode="facebook" />);

    expect(screen.getByText('Get a Verification Number')).toBeInTheDocument();
    // The deep-linked service really is preselected on this one auto-opened instance.
    expect(screen.queryByText('Select a website or service...')).not.toBeInTheDocument();
  });

  it('strips the ?service= param from the URL right after consuming the deep link, so a refresh does not replay it', () => {
    render(<RentNumberButton services={services} autoOpen initialServiceCode="facebook" />);

    expect(mockReplace).toHaveBeenCalledWith('/dashboard');
  });

  it('a manual "Rent Number" click after the deep-link modal is closed starts blank, not re-showing the stale service', () => {
    render(<RentNumberButton services={services} autoOpen initialServiceCode="facebook" />);

    fireEvent.click(screen.getByLabelText('Close'));
    fireEvent.click(screen.getByRole('button', { name: /Rent Number/ }));

    expect(screen.getByText('Get a Verification Number')).toBeInTheDocument();
    expect(screen.getByText('Select a website or service...')).toBeInTheDocument();
  });
});
