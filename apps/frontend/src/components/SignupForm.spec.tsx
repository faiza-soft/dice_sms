import { fireEvent, render, screen } from '@testing-library/react';
import { SignupForm } from './SignupForm';

const mockPush = jest.fn();
const mockSearchParams = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => mockSearchParams,
}));

/**
 * ADR-008 — replaced native HTML5 required/type=email/minLength validation
 * (whose browser-default bubble renders as a plain light popup even in
 * dark mode) with manual checks through the form's existing styled
 * inline-error slot (the same one the "agree to Terms" check already used).
 */
describe('SignupForm', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockPush.mockClear();
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  function submit() {
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
  }

  function fillValidEmailAndPassword() {
    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter2' } });
  }

  it('shows a styled error instead of a native validation bubble when the email is empty', () => {
    render(<SignupForm />);
    submit();

    expect(screen.getByText('Please enter your email address.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a styled error for a malformed email', () => {
    render(<SignupForm />);
    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'not-an-email' },
    });
    submit();

    expect(screen.getByText('Please enter a valid email address.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a styled error when the password is under 6 characters', () => {
    render(<SignupForm />);
    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'abc' } });
    submit();

    expect(
      screen.getByText('Password must be at least 6 characters.'),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('still checks the Terms checkbox after email/password pass, matching the existing behavior', () => {
    render(<SignupForm />);
    fillValidEmailAndPassword();
    submit();

    expect(
      screen.getByText('Please agree to the Terms and Privacy Policy to continue.'),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('submits normally once email, password, and the Terms checkbox are all valid', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) });
    render(<SignupForm />);
    fillValidEmailAndPassword();
    fireEvent.click(screen.getByRole('checkbox'));
    submit();

    expect(await screen.findByText(/creating account/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/signup',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
