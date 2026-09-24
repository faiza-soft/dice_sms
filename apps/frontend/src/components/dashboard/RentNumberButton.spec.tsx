import { fireEvent, render, screen } from '@testing-library/react';
import { RentNumberButton } from './RentNumberButton';
import type { ServiceOption } from '@/lib/dashboardFormat';

describe('RentNumberButton', () => {
  const services: ServiceOption[] = [
    { code: 'wa', name: 'WhatsApp', priceCents: 150, rentMinutes: 7 },
  ];

  beforeEach(() => {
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
    render(<RentNumberButton services={services} autoOpen />);

    expect(screen.getByText('Get a Verification Number')).toBeInTheDocument();
  });
});
