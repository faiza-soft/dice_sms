import { render, screen, waitFor } from '@testing-library/react';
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
    render(<AdminSettingsClient initialSettings={settings} currentAdminId="admin-1" />);
  }

  it('does not call DELETE when Remove is clicked — shows a confirmation first', async () => {
    renderSettings();
    await userEvent.click(screen.getByText('Admin Team'));

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));

    expect(await screen.findByText('Revoke admin access?')).toBeInTheDocument();
    // Appears twice once the dialog opens: once in the admin list row behind
    // it, once in the dialog's own confirmation message.
    expect(screen.getAllByText(/other-admin@example.com/)).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });

  it('Cancel closes the dialog without revoking', async () => {
    renderSettings();
    await userEvent.click(screen.getByText('Admin Team'));

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen.queryByText('Revoke admin access?')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });

  it('Confirm revokes exactly once', async () => {
    renderSettings();
    await userEvent.click(screen.getByText('Admin Team'));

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

    render(<AdminSettingsClient initialSettings={settings} currentAdminId="admin-1" />);
    await userEvent.click(screen.getByRole('button', { name: /^save$/i }));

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

  it('admin sees the Remove button and the Grant-admin form', async () => {
    mockUseCurrentRole.mockReturnValue('admin');
    render(<AdminSettingsClient initialSettings={settings} currentAdminId="admin-1" />);
    await userEvent.click(screen.getByText('Admin Team'));

    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /grant admin/i })).toBeInTheDocument();
  });

  it('staff sees neither the Remove button nor the Grant-admin form', async () => {
    mockUseCurrentRole.mockReturnValue('staff');
    render(<AdminSettingsClient initialSettings={settings} currentAdminId="admin-1" />);
    await userEvent.click(screen.getByText('Admin Team'));

    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /grant admin/i })).not.toBeInTheDocument();
  });
});
