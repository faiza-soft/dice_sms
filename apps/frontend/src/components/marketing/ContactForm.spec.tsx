import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ContactForm } from './ContactForm';

/**
 * ADR-006 regression coverage — the actual bug: any backend error was
 * discarded (`throw new Error('Request failed')`, then a bare catch)
 * in favor of one hardcoded "Could not send" string, hiding real
 * validation/rate-limit errors from the user.
 */
describe('ContactForm', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  function fillAndSubmit() {
    fireEvent.change(screen.getByPlaceholderText('Email'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByPlaceholderText('Message'), {
      target: { value: 'Hello, I need help.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));
  }

  it('shows the real backend validation message on a 400/422, not a generic string', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({ message: ['message must be shorter than or equal to 5000 characters'] }),
    });
    render(<ContactForm />);

    fillAndSubmit();

    expect(
      await screen.findByText('message must be shorter than or equal to 5000 characters'),
    ).toBeInTheDocument();
  });

  it('shows a specific rate-limit message on a 429', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ message: 'ThrottlerException: Too Many Requests' }),
    });
    render(<ContactForm />);

    fillAndSubmit();

    expect(
      await screen.findByText('Too many requests. Please try again in a minute.'),
    ).toBeInTheDocument();
  });

  it('shows a safe generic message on a 500 with no usable body', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    render(<ContactForm />);

    fillAndSubmit();

    expect(
      await screen.findByText("We couldn't send your message right now. Please try again."),
    ).toBeInTheDocument();
  });

  it('shows a network-failure message when the request itself throws', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    render(<ContactForm />);

    fillAndSubmit();

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });

  it('shows the success confirmation on a 200', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    render(<ContactForm />);

    fillAndSubmit();

    expect(await screen.findByText(/message sent/i)).toBeInTheDocument();
  });

  it('disables the submit button while sending, preventing a double-submit', async () => {
    let resolveFetch!: (v: { ok: boolean; status: number; json: () => Promise<unknown> }) => void;
    fetchMock.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      }),
    );
    render(<ContactForm />);

    fillAndSubmit();

    expect(screen.getByRole('button', { name: /sending/i })).toBeDisabled();
    resolveFetch({ ok: true, status: 200, json: async () => ({ ok: true }) });
    await waitFor(() => expect(screen.getByText(/message sent/i)).toBeInTheDocument());
  });
});
