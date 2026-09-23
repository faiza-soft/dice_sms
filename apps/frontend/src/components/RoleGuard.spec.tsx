import { render, screen, waitFor } from '@testing-library/react';
import { RoleGuard } from './RoleGuard';

const mockReplace = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

const mockToast = jest.fn();
jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: (...args: unknown[]) => mockToast(...args),
}));

/**
 * proxy.ts (server-side) is the real authorization boundary — this is only
 * a client-side safety net for a role that changes mid-session, and the
 * only place that can show a redirect toast. Covers the one thing that
 * would be a real bug: the client/admin role mapping, and that it only
 * redirects on an actual mismatch, not on every render.
 */
describe('RoleGuard', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockReplace.mockClear();
    mockToast.mockClear();
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('renders children immediately, before the role check resolves', () => {
    fetchMock.mockReturnValue(new Promise(() => undefined)); // never resolves
    render(
      <RoleGuard area="admin">
        <p>Admin page content</p>
      </RoleGuard>,
    );
    expect(screen.getByText('Admin page content')).toBeInTheDocument();
  });

  it('keeps showing children and never redirects when the area matches', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ role: 'admin' }) });
    render(
      <RoleGuard area="admin">
        <p>Admin page content</p>
      </RoleGuard>,
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.getByText('Admin page content')).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('treats a "staff" role as the admin area, not client', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ role: 'staff' }) });
    render(
      <RoleGuard area="admin">
        <p>Admin page content</p>
      </RoleGuard>,
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('redirects to /dashboard and shows a toast when an admin-area page is rendered for a plain user', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ role: 'user' }) });
    render(
      <RoleGuard area="admin">
        <p>Admin page content</p>
      </RoleGuard>,
    );
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/dashboard'));
    expect(mockToast).toHaveBeenCalled();
    expect(screen.queryByText('Admin page content')).not.toBeInTheDocument(); // swapped for the spinner
  });

  it('redirects to /admin when a client-area page is rendered for an admin', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ role: 'admin' }) });
    render(
      <RoleGuard area="client">
        <p>Client page content</p>
      </RoleGuard>,
    );
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/admin'));
  });

  /**
   * ADR-005 regression coverage — the actual /esim bug: a non-ok /api/me
   * response used to fall through data?.role === undefined, which matched
   * neither 'admin' nor 'staff', silently landing on the 'client' branch —
   * treating "couldn't confirm who this is" as "confirmed normal client"
   * and rendering the page regardless. proxy.ts is still the real
   * authorization boundary and should already have redirected an
   * unauthenticated visitor away from a protected route before this ever
   * mounts, but this component must not compound a gap there (or a
   * mid-visit session expiry) by guessing "client" instead.
   */
  it('redirects to /login instead of rendering content when /api/me returns a non-ok response', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    render(
      <RoleGuard area="client">
        <p>Client page content</p>
      </RoleGuard>,
    );
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'));
    expect(screen.queryByText('Client page content')).not.toBeInTheDocument();
  });

  it('redirects to /login instead of keeping children visible when the role check itself fails over the network', async () => {
    fetchMock.mockRejectedValue(new Error('network error'));
    render(
      <RoleGuard area="admin">
        <p>Admin page content</p>
      </RoleGuard>,
    );
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'));
    expect(screen.queryByText('Admin page content')).not.toBeInTheDocument();
  });
});
