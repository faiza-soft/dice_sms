import { fireEvent, render, screen } from '@testing-library/react';
import { ApiKeyPanel } from './ApiKeyPanel';

/**
 * ADR-007 regression coverage — the actual bug: handleRegenerate was
 * try{...}finally{...} with no catch (a network failure was an unhandled
 * rejection) and had no error state at all — a non-ok response silently
 * did nothing but reset the button.
 */
describe('ApiKeyPanel', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('shows a network-failure message instead of an unhandled rejection', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    render(<ApiKeyPanel initialHasKey={false} />);

    fireEvent.click(screen.getByRole('button', { name: /regenerate/i }));

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });

  it('shows the real backend message on a non-ok response', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ message: 'Too many requests.' }),
    });
    render(<ApiKeyPanel initialHasKey={false} />);

    fireEvent.click(screen.getByRole('button', { name: /regenerate/i }));

    expect(await screen.findByText('Too many requests.')).toBeInTheDocument();
  });

  it('shows the new key on success, with no error message', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ apiKey: 'sk_live_abc123' }) });
    render(<ApiKeyPanel initialHasKey={false} />);

    fireEvent.click(screen.getByRole('button', { name: /regenerate/i }));

    expect(await screen.findByDisplayValue('sk_live_abc123')).toBeInTheDocument();
    expect(screen.queryByText(/could not/i)).not.toBeInTheDocument();
  });
});
