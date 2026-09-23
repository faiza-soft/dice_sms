import { fireEvent, render, screen } from '@testing-library/react';
import { WebhookPanel } from './WebhookPanel';

/**
 * ADR-007 regression coverage — the actual bug: handleSave, handleRegenerateSecret,
 * handleRemove, and handleTest were all try{...}finally{...} with no catch
 * (unlike handleToggleActive, which already had one) — a network failure on
 * any of them silently stranded the UI mid-action with no error message.
 */
describe('WebhookPanel', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  function renderNoWebhook() {
    return render(<WebhookPanel initial={{ hasWebhook: false, url: null, isActive: false }} />);
  }

  function renderWithWebhook() {
    return render(
      <WebhookPanel initial={{ hasWebhook: true, url: 'https://example.com/hook', isActive: true }} />,
    );
  }

  it('handleSave: shows a network-failure message instead of an unhandled rejection', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    renderNoWebhook();

    fireEvent.change(screen.getByPlaceholderText('https://your-server.com/webhooks/sms'), {
      target: { value: 'https://example.com/hook' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });

  it('handleRegenerateSecret: shows a network-failure message instead of an unhandled rejection', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    renderWithWebhook();

    fireEvent.click(screen.getByRole('button', { name: /regenerate secret/i }));

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });

  it('handleRemove: shows a network-failure message instead of an unhandled rejection', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    renderWithWebhook();

    fireEvent.click(screen.getByRole('button', { name: /^remove$/i }));

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });

  it('handleTest: shows a network-failure result instead of an unhandled rejection', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    renderWithWebhook();

    fireEvent.click(screen.getByRole('button', { name: /send test/i }));

    expect(
      await screen.findByText(/Could not reach the server. Please try again./),
    ).toBeInTheDocument();
  });
});
