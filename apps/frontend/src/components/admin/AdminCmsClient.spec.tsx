import { fireEvent, render, screen } from '@testing-library/react';
import { AdminCmsClient } from './AdminCmsClient';

/**
 * ADR-007 regression coverage — the actual bug: handleSave was
 * try{...}finally{...} with no catch — a network failure saving the
 * site-wide announcement banner was silent.
 */
describe('AdminCmsClient', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn().mockRejectedValue(new Error('network down'));
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('shows a network-failure message instead of an unhandled rejection', async () => {
    render(<AdminCmsClient initialBanner={{ message: 'Hello', isEnabled: true }} />);

    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });
});
