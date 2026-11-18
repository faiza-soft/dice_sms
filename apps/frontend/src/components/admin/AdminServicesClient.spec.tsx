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
  familyKey: null,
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

/**
 * Audit finding: an admin-edited "What the customer pays" had zero effect
 * on billing (always overridden by the pinned provider's own cost + margin)
 * and got silently reverted by the next price resync — so the field is now
 * read-only in Edit mode (derived, not an editable input), and never sent
 * in the PATCH body.
 */
describe('AdminServicesClient — retail price is read-only when editing', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockUseCurrentRole.mockReturnValue('admin');
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        return Promise.resolve({ ok: true, json: async () => ({ ...service }) });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }),
      });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('shows the price as a disabled input instead of an editable one', async () => {
    render(
      <AdminServicesClient initialData={{ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));

    const priceInput = await screen.findByDisplayValue('1.00');
    expect(priceInput).toBeDisabled();
  });

  it('does not include basePriceCents in the PATCH body', async () => {
    render(
      <AdminServicesClient initialData={{ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    await screen.findByDisplayValue('1.00');
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/admin/services/svc-1', expect.objectContaining({ method: 'PATCH' })),
    );
    const [, init] = fetchMock.mock.calls.find(([, i]) => i?.method === 'PATCH')!;
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body).not.toHaveProperty('basePriceCents');
  });
});

/**
 * Service.familyKey admin UI — "Edit Service" shows every sibling's own
 * provider pricing in one place (FamilyPricingSection), instead of making
 * the admin open each sibling's own modal in turn. Only when the service
 * being edited actually has a familyKey set.
 */
describe('AdminServicesClient — family pricing section', () => {
  const familyService = { ...service, id: 'svc-facebook', name: 'Facebook', code: 'facebook', familyKey: 'facebook' };
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockUseCurrentRole.mockReturnValue('admin');
    fetchMock = jest.fn((url: string) => {
      if (url === '/api/admin/services/svc-facebook/family') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { ...familyService, providerMappings: [{ providerAccount: { id: 'acc-1', providerName: 'durian-rcs', label: null }, providerCostCents: 9, hiddenFromCustomers: false }] },
            { ...familyService, id: 'svc-facebook-m', name: 'Facebook-M', code: 'facebook-m', providerMappings: [] },
          ],
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ items: [familyService], total: 1, page: 1, limit: 20, pageCount: 1 }),
      });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('shows every family member and its own provider pricing when editing a service with a familyKey', async () => {
    render(
      <AdminServicesClient initialData={{ items: [familyService], total: 1, page: 1, limit: 20, pageCount: 1 }} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));

    await waitFor(() => expect(screen.getByText('Facebook-M')).toBeInTheDocument());
    expect(screen.getByText('durian-rcs')).toBeInTheDocument();
    expect(screen.getByText('No provider mapped.')).toBeInTheDocument();
  });
});

/**
 * Admin "Families" tab (FamiliesView) — lists every existing
 * Service.familyKey group, previously only discoverable by opening one
 * member's own "Edit Service" modal.
 */
describe('AdminServicesClient — Families tab', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    mockUseCurrentRole.mockReturnValue('admin');
    fetchMock = jest.fn((url: string) => {
      if (url === '/api/admin/services/families') {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              familyKey: 'facebook',
              primaryName: 'Facebook',
              members: [
                { id: 'svc-facebook', code: 'facebook', name: 'Facebook', basePriceCents: 19, isActive: true },
                { id: 'svc-facebook-m', code: 'facebook-m', name: 'Facebook-M', basePriceCents: 19, isActive: true },
              ],
            },
          ],
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }),
      });
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('switches to the Families tab and lists every group and its members', async () => {
    render(
      <AdminServicesClient initialData={{ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Families' }));

    await waitFor(() => expect(screen.getByText('Facebook')).toBeInTheDocument());
    expect(screen.getByText('(2 members)')).toBeInTheDocument();
    expect(screen.getByText(/Facebook-M —/)).toBeInTheDocument();
  });

  it('shows the empty state when no family exists yet', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/admin/services/families') {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }),
      });
    });
    render(
      <AdminServicesClient initialData={{ items: [service], total: 1, page: 1, limit: 20, pageCount: 1 }} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Families' }));

    await waitFor(() =>
      expect(screen.getByText('No families yet — every service stands alone on the Pricing page.')).toBeInTheDocument(),
    );
  });
});
