import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminServicesClient } from './AdminServicesClient';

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

const service = {
  id: 'svc-1',
  name: 'WhatsApp',
  code: 'wa',
  basePriceCents: 100,
  ltrDailyPriceCents: null,
    iconUrl: null,
    displayOrder: null,
  isActive: true,
  providerMappings: [],
};

/**
 * ADR-006 regression coverage — the actual bug: clicking the trash icon
 * deleted the service immediately, no confirmation, unlike
 * AdminProvidersClient's ConfirmDialog. Now matches that pattern.
 */
describe('AdminServicesClient — delete confirmation', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockUseCurrentRole.mockReturnValue('admin');
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        return Promise.resolve({ ok: true, json: async () => ({}) });
      }
      // usePaginatedList's own initial-mount GET.
      return Promise.resolve({
        ok: true,
        json: async () => ({ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }),
      });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('does not call DELETE when the trash icon is clicked — shows a confirmation first', async () => {
    render(
      <AdminServicesClient initialData={{ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Delete service?')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });

  it('Cancel closes the dialog without deleting', async () => {
    render(
      <AdminServicesClient initialData={{ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen.queryByText('Delete service?')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });

  it('Confirm deletes exactly once', async () => {
    render(
      <AdminServicesClient initialData={{ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, delete' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/admin/services/svc-1', expect.objectContaining({ method: 'DELETE' })),
    );
    const deleteCalls = fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');
    expect(deleteCalls).toHaveLength(1);
  });
});

/**
 * ADR-007 regression coverage — the actual bug: openCreate()'s providers
 * fetch had no try/catch at all — a network failure left the "Add Service"
 * modal's provider dropdown permanently empty with no explanation.
 */
describe('AdminServicesClient — Add Service network failure', () => {
  it('shows an error in the modal instead of a silently empty provider dropdown', async () => {
    mockUseCurrentRole.mockReturnValue('admin');
    (global as unknown as { fetch: jest.Mock }).fetch = jest
      .fn()
      .mockRejectedValue(new Error('network down'));

    render(
      <AdminServicesClient initialData={{ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }} />,
    );
    await userEvent.click(screen.getByRole('button', { name: /add service/i }));

    expect(
      await screen.findByText('Could not reach the server. Please try again.'),
    ).toBeInTheDocument();
  });
});

/**
 * ADR-006 regression coverage — Issue #9: mutation controls were shown
 * unconditionally regardless of role, unlike AdminUsersClient/
 * AdminPaymentsClient's established canMutate = role !== 'staff' pattern.
 * Backend already rejects a staff mutation attempt here; this verifies the
 * UI now matches that instead of showing live, clickable buttons for an
 * action staff can't actually perform.
 */
describe('AdminServicesClient — staff vs admin UI gating', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }),
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('admin sees Add/Edit/Delete/toggle controls', () => {
    mockUseCurrentRole.mockReturnValue('admin');
    render(
      <AdminServicesClient initialData={{ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }} />,
    );

    expect(screen.getByRole('button', { name: /add service/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
    expect(screen.queryByText('View only')).not.toBeInTheDocument();
  });

  it('staff sees "View only" instead of mutation controls, and no Add button', () => {
    mockUseCurrentRole.mockReturnValue('staff');
    render(
      <AdminServicesClient initialData={{ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }} />,
    );

    expect(screen.queryByRole('button', { name: /add service/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.getByText('View only')).toBeInTheDocument();
  });
});
