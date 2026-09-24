import { fireEvent, render, screen } from '@testing-library/react';
import { LoginForm } from './LoginForm';

const mockPush = jest.fn();
const mockSearchParams = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => mockSearchParams,
}));

/**
 * ADR-008 — replaced native HTML5 required/type=email validation (whose
 * browser-default bubble renders as a plain light popup even in dark mode)
 * with manual checks through the form's existing styled inline-error slot.
 */
describe('LoginForm', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockPush.mockClear();
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  function submit() {
    fireEvent.click(screen.getByRole('button', { name: /sign in to dashboard/i }));
  }

  it('shows a styled error instead of a native validation bubble when the email is empty', () => {
    render(<LoginForm />);
    submit();

    expect(screen.getByText('Please enter your email address.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a styled error for a malformed email', () => {
    render(<LoginForm />);
    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'not-an-email' },
    });
    submit();

    expect(screen.getByText('Please enter a valid email address.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a styled error when the password is empty', () => {
    render(<LoginForm />);
    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'user@example.com' },
    });
    submit();

    expect(screen.getByText('Please enter your password.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('submits normally once email and password are both valid', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ user: { role: 'user' } }) });
    render(<LoginForm />);
    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter2' } });
    submit();

    expect(await screen.findByText(/signing in/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/login',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
