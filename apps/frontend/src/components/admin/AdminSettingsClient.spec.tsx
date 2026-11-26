import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminSettingsClient } from './AdminSettingsClient';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: Object.assign(() => {}, {
    loading: () => 'toast-id',
    success: () => {},
    error: () => {},
  }),
}));

const mockUseCurrentRole = jest.fn();
jest.mock('@/hooks/useCurrentRole', () => ({
  useCurrentRole: () => mockUseCurrentRole(),
}));

const otherAdmin = { id: 'admin-2', email: 'other-admin@example.com', createdAt: new Date().toISOString() };
const settings = {
  siteName: 'DiceSMS',
  supportEmail: 'support@dicesms.com',
  shortTermResendSurchargePercent: 60,
  providerLowBalanceThresholdCents: 500,
  durianCreditsPerDollar: 680,
  defaultRentMinutes: 20,
  depositMode: 'automatic',
  admins: [otherAdmin],
};

/**
 * ADR-006 regression coverage — the actual bug, and the most severe of the
 * five: revoking another admin's access fired immediately on click, no
 * confirmation at all, unlike every other destructive action in the panel.
 */
describe('AdminSettingsClient — revoke admin confirmation', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockUseCurrentRole.mockReturnValue('admin');
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  function renderSettings() {
    render(
      <AdminSettingsClient
        initialSettings={settings}
        currentAdminId="admin-1"
        currentAdminFullName="Admin One"
      />,
    );
  }

  it('does not call DELETE when Remove is clicked — shows a confirmation first', async () => {
    renderSettings();

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));

    expect(await screen.findByText('Revoke admin access?')).toBeInTheDocument();
    // Appears twice once the dialog opens: once in the admin list row behind
    // it, once in the dialog's own confirmation message.
    expect(screen.getAllByText(/other-admin@example.com/)).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });

  it('Cancel closes the dialog without revoking', async () => {
    renderSettings();

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen.queryByText('Revoke admin access?')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });

  it('Confirm revokes exactly once', async () => {
    renderSettings();

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, revoke access' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/settings/admins/admin-2',
        expect.objectContaining({ method: 'DELETE' }),
      ),
    );
    const deleteCalls = fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');
    expect(deleteCalls).toHaveLength(1);
  });
});

/**
 * Covers the "My Account" section added alongside BlogPost.authorId — the
 * only place an admin/staff account (blocked from /profile — see
 * RoleGuard/proxy.ts) can change the display name their blog posts show.
 */
describe('AdminSettingsClient — My Account (full name)', () => {
  it('saves the full name via PATCH /api/auth/profile, seeded from the current value', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
    mockUseCurrentRole.mockReturnValue('admin');

    render(
      <AdminSettingsClient
        initialSettings={settings}
        currentAdminId="admin-1"
        currentAdminFullName="Admin One"
      />,
    );

    const nameInput = screen.getByDisplayValue('Admin One');
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, 'Renamed Admin');
    const myAccountCard = screen.getByText('My Account').closest('div') as HTMLElement;
    await userEvent.click(within(myAccountCard).getByRole('button', { name: /^save$/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/auth/profile',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ fullName: 'Renamed Admin' }),
        }),
      ),
    );
    expect(await within(myAccountCard).findByText('Saved.')).toBeInTheDocument();
  });

  it('shows a network-failure message instead of an unhandled rejection', async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest
      .fn()
      .mockRejectedValue(new Error('network down'));
    mockUseCurrentRole.mockReturnValue('admin');

    render(
      <AdminSettingsClient
        initialSettings={settings}
        currentAdminId="admin-1"
        currentAdminFullName="Admin One"
      />,
    );
    const myAccountCard = screen.getByText('My Account').closest('div') as HTMLElement;
    await userEvent.click(within(myAccountCard).getByRole('button', { name: /^save$/i }));

    expect(
      await within(myAccountCard).findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });
});

/**
 * ADR-007 regression coverage — the actual bug: handleSaveGeneral was
 * try{...}finally{...} with no catch — a network failure saving the site
 * name/support email/surcharge setting was silent.
 */
describe('AdminSettingsClient — General tab network failure', () => {
  it('shows a network-failure message instead of an unhandled rejection', async () => {
    mockUseCurrentRole.mockReturnValue('admin');
    (global as unknown as { fetch: jest.Mock }).fetch = jest
      .fn()
      .mockRejectedValue(new Error('network down'));

    render(
      <AdminSettingsClient
        initialSettings={settings}
        currentAdminId="admin-1"
        currentAdminFullName="Admin One"
      />,
    );
    // Two "Save" buttons now (My Account + General) — General's is the one
    // inside the "General" heading's own card.
    const generalCard = screen.getByText('General').closest('div') as HTMLElement;
    await userEvent.click(within(generalCard).getByRole('button', { name: /^save$/i }));

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });
});

/** ADR-006 regression coverage — Issue #9: this page had no role gating at all. */
describe('AdminSettingsClient — staff vs admin UI gating', () => {
  beforeEach(() => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({}) });
  });

  it('admin sees the Remove/Edit buttons and the Add Admin button', async () => {
    mockUseCurrentRole.mockReturnValue('admin');
    render(<AdminSettingsClient initialSettings={settings} currentAdminId="admin-1" currentAdminFullName="Admin One" />);

    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add admin/i })).toBeInTheDocument();
  });

  it('staff sees no mutation controls at all', async () => {
    mockUseCurrentRole.mockReturnValue('staff');
    render(<AdminSettingsClient initialSettings={settings} currentAdminId="admin-1" currentAdminFullName="Admin One" />);

    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add admin/i })).not.toBeInTheDocument();
  });
});

/**
 * Covers the Add Admin / Edit Admin modals added alongside
 * POST/PATCH /admin/settings/admins — both the happy path and an inline
 * error shown inside the modal (not lost behind it) on failure.
 */
describe('AdminSettingsClient — Add/Edit admin modals', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockUseCurrentRole.mockReturnValue('admin');
  });

  it('Add Admin: submits email+password and adds the new admin to the list', async () => {
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (url === '/api/admin/settings/admins' && init?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: 'admin-3', email: 'new-admin@example.com', createdAt: new Date().toISOString() }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;

    render(<AdminSettingsClient initialSettings={settings} currentAdminId="admin-1" currentAdminFullName="Admin One" />);
    await userEvent.click(screen.getByRole('button', { name: /add admin/i }));

    await userEvent.type(screen.getByPlaceholderText('admin@example.com'), 'new-admin@example.com');
    await userEvent.type(screen.getByPlaceholderText(/leave blank to grant/i), 'a-real-password');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add Admin' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/settings/admins',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ email: 'new-admin@example.com', password: 'a-real-password' }),
        }),
      ),
    );
    expect(await screen.findByText('new-admin@example.com')).toBeInTheDocument();
    // Modal closes on success.
    expect(screen.queryByPlaceholderText('admin@example.com')).not.toBeInTheDocument();
  });

  it('Add Admin: shows the backend error inside the modal instead of losing it behind the overlay', async () => {
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (url === '/api/admin/settings/admins' && init?.method === 'POST') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Another account already uses that email' }) });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;

    render(<AdminSettingsClient initialSettings={settings} currentAdminId="admin-1" currentAdminFullName="Admin One" />);
    await userEvent.click(screen.getByRole('button', { name: /add admin/i }));
    await userEvent.type(screen.getByPlaceholderText('admin@example.com'), 'taken@example.com');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add Admin' }));

    expect(await screen.findByText('Another account already uses that email')).toBeInTheDocument();
    // Modal stays open on failure.
    expect(screen.getByPlaceholderText('admin@example.com')).toBeInTheDocument();
  });

  it('Edit Admin: submits the changed email and updates the list, leaving password untouched when blank', async () => {
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (url === '/api/admin/settings/admins/admin-2' && init?.method === 'PATCH') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: 'admin-2', email: 'renamed-admin@example.com', createdAt: otherAdmin.createdAt }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;

    render(<AdminSettingsClient initialSettings={settings} currentAdminId="admin-1" currentAdminFullName="Admin One" />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));

    const emailInput = screen.getByDisplayValue('other-admin@example.com');
    await userEvent.clear(emailInput);
    await userEvent.type(emailInput, 'renamed-admin@example.com');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/settings/admins/admin-2',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ email: 'renamed-admin@example.com' }),
        }),
      ),
    );
    expect(await screen.findByText('renamed-admin@example.com')).toBeInTheDocument();
  });
});
