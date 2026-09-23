import { fireEvent, render, screen } from '@testing-library/react';
import { TwoFactorPanel } from './TwoFactorPanel';

/**
 * ADR-007 regression coverage — the actual bug: startSetup, confirmEnable,
 * and confirmDisable were all try{...}finally{...} with no catch. A network
 * failure while toggling 2FA was silent — particularly risky here since a
 * user could believe the toggle took effect when the request never
 * completed.
 */
describe('TwoFactorPanel', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('startSetup: shows a network-failure message instead of an unhandled rejection', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    render(<TwoFactorPanel initialEnabled={false} />);

    fireEvent.click(screen.getByRole('switch', { name: /enable two-factor authentication/i }));

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });

  it('confirmEnable: shows a network-failure message instead of an unhandled rejection', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({}) }); // startSetup succeeds
    render(<TwoFactorPanel initialEnabled={false} />);
    fireEvent.click(screen.getByRole('switch', { name: /enable two-factor authentication/i }));
    await screen.findByPlaceholderText('123456');

    fetchMock.mockRejectedValueOnce(new Error('network down')); // confirmEnable fails
    fireEvent.change(screen.getByPlaceholderText('123456'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /confirm & enable/i }));

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });

  it('confirmDisable: shows a network-failure message instead of an unhandled rejection', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    render(<TwoFactorPanel initialEnabled />);

    fireEvent.click(screen.getByRole('switch', { name: /disable two-factor authentication/i }));
    const passwordInput = document.querySelector('input[type="password"]') as HTMLInputElement;
    fireEvent.change(passwordInput, { target: { value: 'hunter2' } });
    fireEvent.click(screen.getByRole('button', { name: /disable 2fa/i }));

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });
});
