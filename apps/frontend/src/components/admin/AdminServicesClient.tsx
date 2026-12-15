'use client';

import { useEffect, useState } from 'react';
import Select from 'react-select';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Modal } from '@/components/Modal';
import { TablePagination } from '@/components/TablePagination';
import { SearchInput } from '@/components/SearchInput';
import { LoadingOverlay } from '@/components/LoadingOverlay';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { EditIcon, PlusIcon, TrashIcon } from '@/components/icons';
import { useCurrentRole } from '@/hooks/useCurrentRole';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { formatPrice } from '@/lib/format';
import { mutate } from '@/lib/mutate';
import { Paginated } from '@/lib/pagination';

interface ActiveProvider {
  id: string;
  providerName: string;
  /** Distinguishes this account from another account of the same providerName (e.g. two Tell A Bot accounts) — null until an admin sets one. */
  label: string | null;
}

interface AdminService {
  id: string;
  name: string;
  code: string;
  basePriceCents: number;
  ltrDailyPriceCents: number | null;
  iconUrl: string | null;
  displayOrder: number | null;
  isActive: boolean;
  /** See Service.familyKey's schema comment — null means "stands alone" on the public catalog. */
  familyKey: string | null;
  providerMappings: {
    providerAccount: ActiveProvider;
    providerCostCents?: number;
    /** Fixed sell price; null means automatic (cost + margin). */
    customPriceCents?: number | null;
    hiddenFromCustomers?: boolean;
  }[];
}

interface CatalogEntry {
  providerServiceCode: string;
  shortTermAvailable: number;
  longTermAvailable?: number;
  wholesaleCostCents?: number;
  ltrWholesaleCostCents?: number;
}

/** Mirrors the backend's SELL_MARGIN_CENTS — only used to preview the automatic price. */
const SELL_MARGIN_CENTS = 10;

const EMPTY_FORM = { name: '', code: '', basePriceCents: '', ltrDailyPriceCents: '', iconUrl: '', displayOrder: '', providerServiceCode: '', providerCostCents: '', familyKey: '' };

/**
 * One provider's cost and optional fixed sell price for a service, editable
 * in place, plus whether that
 * one (service, provider) price option is hidden from the customer-facing
 * price list (see ProviderServiceMap.hiddenFromCustomers' schema comment).
 * Saving re-prices the service and/or applies the hidden flag together,
 * in one PATCH.
 */
function ProviderCostEditor({
  serviceId,
  providerAccountId,
  label,
  costCents,
  customPriceCents,
  hidden,
  onSaved,
}: {
  serviceId: string;
  providerAccountId: string;
  label: string;
  costCents?: number;
  customPriceCents?: number | null;
  hidden?: boolean;
  onSaved: () => void;
}) {
  const [value, setValue] = useState(costCents !== undefined ? (costCents / 100).toFixed(2) : '');
  const [price, setPrice] = useState(customPriceCents ? (customPriceCents / 100).toFixed(2) : '');
  const [hiddenValue, setHiddenValue] = useState(!!hidden);
  const [saving, setSaving] = useState(false);

  const cents = Math.round(Number(value) * 100);
  const costValid = value.trim() !== '' && Number.isFinite(cents) && cents >= 0;
  const customCents = price.trim() === '' ? null : Math.round(Number(price) * 100);
  const priceValid = customCents === null || (Number.isFinite(customCents) && customCents > 0);
  const losesMoney = costValid && customCents !== null && priceValid && customCents < cents;

  async function save() {
    if (!costValid || !priceValid) return;
    setSaving(true);
    try {
      await mutate(
        `/api/admin/services/${serviceId}/provider-cost`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            providerAccountId,
            // Only when edited — the automatic sync may have updated it since this page loaded.
            ...(cents !== costCents && { providerCostCents: cents }),
            customPriceCents: customCents,
            hiddenFromCustomers: hiddenValue,
          }),
        },
        { loading: 'Saving…', success: 'Saved.' },
      );
      onSaved();
    } catch {
      // mutate() already showed the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="min-w-0 truncate">{label}</span>
      <label className="flex shrink-0 items-center gap-1 text-slate-500 dark:text-slate-400">
        Cost
        <input
          type="number"
          min="0"
          step="0.01"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label={`Cost for ${label}`}
          className="w-20 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
      </label>
      <label className="flex shrink-0 items-center gap-1 text-slate-500 dark:text-slate-400">
        Custom price
        <input
          type="number"
          min="0.01"
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder={costValid ? `Auto ${((cents + SELL_MARGIN_CENTS) / 100).toFixed(2)}` : 'Auto'}
          title="Leave empty to sell at cost + $0.10"
          aria-label={`Custom price for ${label}`}
          className="w-24 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </label>
      <label className="flex shrink-0 items-center gap-1 text-slate-500 dark:text-slate-400">
        <input
          type="checkbox"
          checked={hiddenValue}
          onChange={(e) => setHiddenValue(e.target.checked)}
          aria-label={`Hide ${label} from customers`}
        />
        Hidden
      </label>
      <button
        type="button"
        onClick={save}
        disabled={saving || !costValid || !priceValid}
        className="rounded bg-indigo-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        Save
      </button>
      {losesMoney && (
        <span className="w-full text-amber-600 dark:text-amber-400">This price is below the provider&apos;s cost — every rental loses money.</span>
      )}
    </div>
  );
}

/**
 * Lets an admin manage a whole Service.familyKey group's pricing from one
 * place — every sibling's own provider mappings, each editable in-line —
 * instead of opening each sibling's own "Edit Service" modal in turn. Only
 * rendered while editing a service whose form.familyKey is non-empty (see
 * the modal's own usage below); fetches on every open and on save, since
 * a cost/hidden change on one sibling should be visible without closing
 * and reopening.
 */
function FamilyPricingSection({ serviceId }: { serviceId: string }) {
  const [members, setMembers] = useState<AdminService[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  function load() {
    setLoadError(false);
    fetch(`/api/admin/services/${serviceId}/family`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('failed'))))
      .then((data: AdminService[]) => setMembers(data))
      .catch(() => setLoadError(true));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceId]);

  if (loadError) {
    return <p className="text-xs text-rose-600">Could not load family members.</p>;
  }
  if (!members) {
    return <p className="text-xs text-slate-400 dark:text-slate-500">Loading family…</p>;
  }
  if (members.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
      <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
        Family pricing — every member of this group, each provider&apos;s own price.
      </p>
      {members.map((m) => (
        <div key={m.id} className="space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {m.name} <span className="font-mono text-slate-400 dark:text-slate-500">({m.code})</span>
          </p>
          {m.providerMappings.length > 0 ? (
            <div className="flex flex-col gap-1 pl-2">
              {m.providerMappings.map((pm) => (
                <ProviderCostEditor
                  key={pm.providerAccount.id}
                  serviceId={m.id}
                  providerAccountId={pm.providerAccount.id}
                  label={pm.providerAccount.label ? `${pm.providerAccount.label} (${pm.providerAccount.providerName})` : pm.providerAccount.providerName}
                  costCents={pm.providerCostCents}
                  customPriceCents={pm.customPriceCents}
                  hidden={pm.hiddenFromCustomers}
                  onSaved={load}
                />
              ))}
            </div>
          ) : (
            <p className="pl-2 text-xs text-slate-300 dark:text-slate-600">No provider mapped.</p>
          )}
        </div>
      ))}
    </div>
  );
}

export function AdminServicesClient({ initialData }: { initialData: Paginated<AdminService> }) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';
  // Independent from the "Add Service" modal's own `providers` state below
  // (which only populates when that modal opens) — this one is needed as
  // soon as the page loads, to fill the filter dropdown.
  const [filterProviders, setFilterProviders] = useState<ActiveProvider[]>([]);
  const [providerFilter, setProviderFilter] = useState('');
  useEffect(() => {
    fetch('/api/admin/providers?limit=50', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items: ActiveProvider[] } | null) => {
        if (data) setFilterProviders(data.items);
      })
      .catch(() => {
        // Filter dropdown just stays at "All Providers" — not worth its own error UI.
      });
  }, []);
  const {
    items: services,
    total,
    pageCount,
    page,
    setPage,
    limit,
    setLimit,
    searchInput,
    setSearchInput,
    submitSearch,
    clearSearch,
    loading,
    refetch: fetchList,
  } = usePaginatedList<AdminService>('/api/admin/services', initialData, { providerAccountId: providerFilter });
  const [view, setView] = useState<'services' | 'families'>('services');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminService | null>(null);
  // Set only when create's backend rejects with the same-active-name warning
  // (see AdminServicesService.create) — holds the exact body already typed
  // so "add anyway" can resubmit it unchanged, just with confirmDuplicateName
  // added, instead of making the admin re-fill the whole form.
  const [duplicateNameWarning, setDuplicateNameWarning] = useState<{
    message: string;
    body: Record<string, unknown>;
  } | null>(null);

  // ============= Provider → catalog picker (create mode only) =============
  // Pick a provider first, then a real service from that provider's own
  // live catalog — its native code and wholesale cost auto-fill instead of
  // being hand-typed. Only providers whose adapter exposes a catalog
  // (currently Tell A Bot) support this; others fall back to the plain
  // manual code/cost fields below, same as before this existed.
  const [providers, setProviders] = useState<ActiveProvider[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState('');
  const [catalog, setCatalog] = useState<CatalogEntry[] | null>(null);
  // True when the catalog above is sample data (the provider is
  // catalog-capable but has no real credentials configured yet) rather than
  // a real, live response — see AdminProvidersService.getCatalog.
  const [catalogIsDemo, setCatalogIsDemo] = useState(false);
  const [selectedProviderServiceCode, setSelectedProviderServiceCode] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogUnsupported, setCatalogUnsupported] = useState<string | null>(null);

  async function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setSelectedProviderId('');
    setCatalog(null);
    setCatalogIsDemo(false);
    setSelectedProviderServiceCode('');
    setCatalogUnsupported(null);
    setModalOpen(true);

    // Every configured provider, not just currently-active ones — browsing
    // a provider's catalog to prep a service for it is independent of
    // whether that provider is live-routing traffic right now.
    try {
      const res = await fetch('/api/admin/providers?limit=50', { cache: 'no-store' });
      if (res.ok) {
        const data: { items: ActiveProvider[] } = await res.json();
        setProviders(data.items);
      } else {
        setError('Could not load providers. Please try again.');
      }
    } catch {
      setError('Could not reach the server. Please try again.');
    }
  }

  function openEdit(service: AdminService) {
    setEditingId(service.id);
    setForm({
      name: service.name,
      code: service.code,
      basePriceCents: (service.basePriceCents / 100).toFixed(2),
      ltrDailyPriceCents: service.ltrDailyPriceCents ? (service.ltrDailyPriceCents / 100).toFixed(2) : '',
      iconUrl: service.iconUrl ?? '',
      displayOrder: service.displayOrder != null ? String(service.displayOrder) : '',
      providerServiceCode: '',
      providerCostCents: '',
      familyKey: service.familyKey ?? '',
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleProviderChange(providerId: string) {
    setSelectedProviderId(providerId);
    setCatalog(null);
    setCatalogIsDemo(false);
    setSelectedProviderServiceCode('');
    setCatalogUnsupported(null);
    setForm((f) => ({ ...f, providerServiceCode: '', providerCostCents: '' }));
    if (!providerId) return;

    setCatalogLoading(true);
    try {
      const res = await fetch(`/api/admin/providers/${providerId}/catalog`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setCatalogUnsupported(data.message ?? "This provider doesn't support live catalog browsing — enter service details manually.");
        return;
      }
      const { isDemo, entries }: { isDemo: boolean; entries: CatalogEntry[] } = data;
      setCatalog(entries);
      setCatalogIsDemo(isDemo);
    } catch {
      setCatalogUnsupported('Could not load this provider’s catalog — enter service details manually.');
    } finally {
      setCatalogLoading(false);
    }
  }

  function handleCatalogServiceChange(providerServiceCode: string) {
    setSelectedProviderServiceCode(providerServiceCode);
    const entry = catalog?.find((c) => c.providerServiceCode === providerServiceCode);
    if (!entry) return;
    // Fully derived from the provider's own catalog entry, not a typing
    // suggestion — Name/Code/provider code/provider cost are no longer
    // editable inputs once a catalog service is picked (see catalogPicked
    // below); only the retail price stays a manual, required field.
    setForm((f) => ({
      ...f,
      name: entry.providerServiceCode.charAt(0).toUpperCase() + entry.providerServiceCode.slice(1),
      code: entry.providerServiceCode.toLowerCase().replace(/\s+/g, '-'),
      providerServiceCode: entry.providerServiceCode,
      providerCostCents: entry.wholesaleCostCents !== undefined ? (entry.wholesaleCostCents / 100).toFixed(2) : '',
    }));
  }

  async function submitService(body: Record<string, unknown>) {
    await mutate(
      editingId ? `/api/admin/services/${editingId}` : '/api/admin/services',
      {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      editingId
        ? { loading: 'Saving service…', success: 'Service saved.' }
        : { loading: 'Adding service…', success: 'Service added.' },
    );
    setModalOpen(false);
    fetchList({ silent: true });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const ltrDailyPriceCents = form.ltrDailyPriceCents ? Math.round(Number(form.ltrDailyPriceCents) * 100) : 0;
    const body = editingId
      ? { name: form.name, code: form.code, ltrDailyPriceCents, iconUrl: form.iconUrl.trim() || null, displayOrder: form.displayOrder ? Number(form.displayOrder) : null, familyKey: form.familyKey.trim() || null }
      : {
          name: form.name,
          code: form.code,
          basePriceCents: Math.round(Number(form.basePriceCents) * 100),
          ltrDailyPriceCents,
          iconUrl: form.iconUrl.trim() || null,
          displayOrder: form.displayOrder ? Number(form.displayOrder) : null,
          providerServiceCode: form.providerServiceCode,
          providerCostCents: Math.round(Number(form.providerCostCents) * 100),
          ...(selectedProviderId && { providerAccountId: selectedProviderId }),
        };
    try {
      await submitService(body);
    } catch (err) {
      const message = err instanceof Error ? err.message : `Could not ${editingId ? 'save' : 'create'} the service.`;
      // Backend-recognized signal for "an active service with this exact
      // name already exists" (see AdminServicesService.create) — surfaced
      // as a confirm dialog instead of a plain inline error, since this one
      // is recoverable by resubmitting the same body with one flag added.
      if (!editingId && message.includes('confirmDuplicateName')) {
        setDuplicateNameWarning({ message, body });
        return;
      }
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDuplicateName() {
    if (!duplicateNameWarning) return;
    setSaving(true);
    try {
      await submitService({ ...duplicateNameWarning.body, confirmDuplicateName: true });
      setDuplicateNameWarning(null);
    } catch (err) {
      setDuplicateNameWarning(null);
      setError(err instanceof Error ? err.message : 'Could not create the service.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(service: AdminService) {
    try {
      await mutate(
        `/api/admin/services/${service.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: !service.isActive }),
        },
        {
          loading: service.isActive ? 'Disabling…' : 'Enabling…',
          success: service.isActive ? 'Disabled.' : 'Enabled.',
        },
      );
    } catch {
      return;
    }
    fetchList({ silent: true });
  }

  // A service with any rental history can't be deleted (real FK constraint,
  // not just a UI rule — see admin-services.service.ts) — the backend's
  // error message explains that and points at Disable instead — mutate()'s
  // own error toast surfaces it as-is, no separate inline copy needed.
  async function handleDelete(service: AdminService) {
    setConfirmDelete(null);
    try {
      await mutate(
        `/api/admin/services/${service.id}`,
        { method: 'DELETE' },
        { loading: 'Deleting…', success: 'Service deleted.' },
      );
    } catch {
      return;
    }
    fetchList({ silent: true });
  }

  const manualProviderEntry = editingId === null && (catalogUnsupported !== null || selectedProviderId === '');
  const selectedCatalogEntry = catalog?.find((c) => c.providerServiceCode === selectedProviderServiceCode) ?? null;
  // A real catalog service has been picked — Name/Code/provider identity are
  // fully derived from it, so only the retail price (and optionally the
  // provider's own wholesale cost, when the catalog didn't report one)
  // still needs a manual, required input.
  const catalogPicked = editingId === null && selectedCatalogEntry !== null;
  // A real provider catalog (Tell A Bot's especially) can run into the
  // hundreds of entries — a plain native <select> with that many <option>s
  // triggers the browser's own multi-column dropdown rendering, which
  // isn't bounded by the modal and spills off the right edge of the
  // screen. react-select's menu is always a single, contained, scrollable
  // column (see menuList below) regardless of option count, and as a
  // bonus gets free type-to-filter over a list this long.
  const catalogSelectOptions = (catalog ?? []).map((c) => ({
    value: c.providerServiceCode,
    label: `${c.providerServiceCode}${
      c.wholesaleCostCents !== undefined ? ` — ${formatPrice(c.wholesaleCostCents)} wholesale` : ''
    } (~${c.shortTermAvailable} available)`,
  }));

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader
        title="Services & Pricing"
        subtitle="Manage every service DiceSMS resells, its retail price, and provider mapping."
        action={
          canMutate && (
            <button
              onClick={openCreate}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              <PlusIcon width={16} height={16} /> Add Service
            </button>
          )
        }
      />

      <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={submitSearch} onClear={clearSearch} placeholder="Search services..." />
          {view === 'services' && (
            <select
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
              className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              aria-label="Filter by provider"
            >
              <option value="">All Providers</option>
              {filterProviders.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label || p.providerName}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex shrink-0 rounded-lg border border-slate-200 p-0.5 text-sm font-medium dark:border-slate-700">
          <button
            type="button"
            onClick={() => setView('services')}
            className={`rounded-md px-3 py-1.5 transition-colors ${view === 'services' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'}`}
          >
            Services
          </button>
          <button
            type="button"
            onClick={() => setView('families')}
            className={`rounded-md px-3 py-1.5 transition-colors ${view === 'families' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'}`}
          >
            Families
          </button>
        </div>
      </div>

      {view === 'families' && <FamiliesView canMutate={canMutate} />}

      {view === 'services' && (
      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[900px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Name</th>
                <th className="pb-2 font-medium">Code</th>
                <th className="pb-2 font-medium">Provider</th>
                <th className="pb-2 font-medium">Retail Price</th>
                <th className="pb-2 font-medium">LTR Price / day</th>
                <th className="pb-2 font-medium">Active</th>
                <th className="pb-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-2 text-slate-900 dark:text-slate-100">
                    {s.name}
                    {s.familyKey && (
                      <span
                        title={`Grouped under family "${s.familyKey}"`}
                        className="ml-1.5 rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"
                      >
                        {s.familyKey === s.code ? 'primary' : 'variant'}
                      </span>
                    )}
                  </td>
                  <td className="py-2 font-mono text-slate-600 dark:text-slate-400">{s.code}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">
                    {s.providerMappings.length > 0 ? (
                      <div className="flex flex-col gap-1">
                        {s.providerMappings.map((m) => (
                          <ProviderCostEditor
                            key={m.providerAccount.id}
                            serviceId={s.id}
                            providerAccountId={m.providerAccount.id}
                            label={m.providerAccount.label ? `${m.providerAccount.label} (${m.providerAccount.providerName})` : m.providerAccount.providerName}
                            costCents={m.providerCostCents}
                            customPriceCents={m.customPriceCents}
                            hidden={m.hiddenFromCustomers}
                            onSaved={() => fetchList({ silent: true })}
                          />
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-300 dark:text-slate-600">—</span>
                    )}
                  </td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">{formatPrice(s.basePriceCents)}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">
                    {s.ltrDailyPriceCents ? formatPrice(s.ltrDailyPriceCents) : <span className="text-slate-300 dark:text-slate-600">—</span>}
                  </td>
                  <td className="py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        s.isActive
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {s.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">
                    {canMutate ? (
                      <span className="inline-flex items-center gap-2">
                        <ToggleSwitch
                          checked={s.isActive}
                          onChange={() => toggleActive(s)}
                          label={s.isActive ? 'Disable' : 'Enable'}
                        />
                        <button
                          onClick={() => openEdit(s)}
                          title="Edit"
                          aria-label="Edit"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
                        >
                          <EditIcon width={15} height={15} />
                        </button>
                        <button
                          onClick={() => setConfirmDelete(s)}
                          title="Delete"
                          aria-label="Delete"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                        >
                          <TrashIcon width={15} height={15} />
                        </button>
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 dark:text-slate-500">View only</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {services.length === 0 && <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No services found.</p>}
        </div>

        <div className="mt-3 shrink-0">
          <TablePagination
            page={page}
            pageCount={pageCount}
            totalItems={total}
            onPageChange={setPage}
            pageSize={limit}
            onPageSizeChange={setLimit}
          />
        </div>
      </div>
      )}

      {modalOpen && (
        <Modal title={editingId ? 'Edit Service' : 'Add Service'} onClose={() => setModalOpen(false)} maxWidthClassName="max-w-xl">
          <form onSubmit={handleSave} className="space-y-4 text-sm">
            {!editingId && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">1. Provider</label>
                  <select
                    required
                    value={selectedProviderId}
                    onChange={(e) => handleProviderChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Select a provider…</option>
                    {providers.map((p) => (
                      <option key={p.id} value={p.id} className="capitalize">
                        {p.label ? `${p.label} (${p.providerName})` : p.providerName}
                      </option>
                    ))}
                  </select>
                </div>

                {catalogLoading && <p className="text-xs text-slate-400 dark:text-slate-500">Loading this provider&apos;s service list…</p>}

                {catalogUnsupported && <p className="text-xs text-amber-600 dark:text-amber-400">{catalogUnsupported}</p>}

                {catalog && (
                  <div>
                    {(() => {
                      const selected = providers.find((p) => p.id === selectedProviderId);
                      const selectedLabel = selected
                        ? selected.label
                          ? `${selected.label} (${selected.providerName})`
                          : selected.providerName
                        : '';
                      return (
                        <label className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                          2. Service (from {selectedLabel}&apos;s {catalogIsDemo ? 'sample' : 'live'} catalog)
                          {catalogIsDemo && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                              Demo data
                            </span>
                          )}
                        </label>
                      );
                    })()}
                    {catalogIsDemo && (
                      <p className="mb-1.5 text-xs text-amber-600 dark:text-amber-400">
                        This provider has no real credentials configured yet, so these are sample services — real ones will show automatically once credentials are set.
                      </p>
                    )}
                    <Select
                      inputId="catalog-service-select"
                      unstyled
                      options={catalogSelectOptions}
                      value={catalogSelectOptions.find((o) => o.value === selectedProviderServiceCode) ?? null}
                      onChange={(opt) => handleCatalogServiceChange(opt?.value ?? '')}
                      placeholder="Select a service…"
                      noOptionsMessage={() => 'No services match'}
                      classNames={{
                        control: ({ isFocused }) =>
                          `rounded-lg border bg-white px-2.5 py-1 text-sm shadow-sm transition-colors dark:bg-slate-800 ${
                            isFocused ? 'border-indigo-500 ring-2 ring-indigo-500/20' : 'border-slate-200 dark:border-slate-700'
                          }`,
                        placeholder: () => 'text-slate-400 dark:text-slate-500',
                        input: () => 'text-slate-900 dark:text-slate-100',
                        singleValue: () => 'text-slate-900 dark:text-slate-100',
                        menu: () => 'relative z-10 mt-1 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden dark:border-slate-700 dark:bg-slate-900',
                        menuList: () => 'max-h-64 overflow-y-auto py-1.5',
                        option: ({ isFocused, isSelected }) =>
                          `px-3 py-2 cursor-pointer text-sm ${
                            isSelected
                              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-400'
                              : isFocused
                                ? 'bg-slate-50 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                                : 'bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100'
                          }`,
                        noOptionsMessage: () => 'px-3 py-6 text-center text-sm text-slate-400 dark:text-slate-500',
                        indicatorSeparator: () => 'hidden',
                        dropdownIndicator: () => 'shrink-0 text-slate-400 px-1.5 dark:text-slate-500',
                        clearIndicator: () => 'shrink-0 text-slate-400 px-1.5 cursor-pointer hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300',
                      }}
                    />
                  </div>
                )}

                {catalogPicked && selectedCatalogEntry && (
                  <div className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <p>
                      <span className="font-medium">Name:</span> {form.name}
                      <span className="mx-2 text-emerald-300 dark:text-emerald-600">·</span>
                      <span className="font-medium">Code:</span> {form.code}
                      <span className="mx-2 text-emerald-300 dark:text-emerald-600">·</span>
                      <span className="font-medium">Provider&apos;s code:</span> {form.providerServiceCode}
                    </p>
                    <p>
                      <span className="font-medium">Cost to us (wholesale):</span>{' '}
                      {selectedCatalogEntry.wholesaleCostCents !== undefined ? formatPrice(selectedCatalogEntry.wholesaleCostCents) : 'not reported — enter below'}
                    </p>
                    <p className="pt-1 text-emerald-600 dark:text-emerald-400">All auto-filled from the provider — just set what YOU charge the customer below.</p>
                  </div>
                )}
              </div>
            )}

            {catalogPicked && selectedCatalogEntry?.wholesaleCostCents === undefined && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Cost to us — wholesale (USD, not reported by this provider)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={form.providerCostCents}
                  onChange={(e) => setForm({ ...form, providerCostCents: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            {(editingId !== null || !catalogPicked) && (
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Name</label>
                  <input
                    placeholder="e.g. WhatsApp"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Code</label>
                  <input
                    placeholder="e.g. wa"
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {editingId && (
                    <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                      This is the lookup key rentals and the legacy API use — changing it breaks anything already
                      referencing the old code.
                    </p>
                  )}
                </div>
                {!editingId && manualProviderEntry && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Provider&apos;s service code</label>
                      <input
                        placeholder="e.g. wa"
                        required
                        value={form.providerServiceCode}
                        onChange={(e) => setForm({ ...form, providerServiceCode: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Cost to us — wholesale (USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={form.providerCostCents}
                        onChange={(e) => setForm({ ...form, providerCostCents: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  What the customer pays (USD) {!editingId && <span className="text-rose-500">*</span>}
                </label>
                {editingId ? (
                  <>
                    <input
                      type="number"
                      disabled
                      value={form.basePriceCents}
                      className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                    />
                    <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                      The lowest price among active providers. To change it, set a custom price next to the provider in the
                      services list.
                    </p>
                  </>
                ) : (
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.basePriceCents}
                    onChange={(e) => setForm({ ...form, basePriceCents: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Long-term price per day (USD, optional)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.ltrDailyPriceCents}
                  onChange={(e) => setForm({ ...form, ltrDailyPriceCents: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Leave blank to keep long-term rental unavailable for this service.</p>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Display order (optional)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.displayOrder}
                onChange={(e) => setForm({ ...form, displayOrder: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Lower numbers show first on the pricing page. Leave blank to sort by name.</p>
            </div>

            {editingId && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Family key (optional)</label>
                <input
                  type="text"
                  value={form.familyKey}
                  onChange={(e) => setForm({ ...form, familyKey: e.target.value })}
                  placeholder="e.g. facebook"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  Groups near-duplicate catalog listings of the same real brand (e.g. &quot;Facebook&quot;, &quot;Facebook-M&quot;) into one public pricing card. Set this to the <span className="font-mono">code</span> of whichever one of them should be the card shown to customers — every service sharing that exact value becomes a price option under it. Leave blank for a standalone service.
                </p>
              </div>
            )}

            {editingId && form.familyKey.trim() && <FamilyPricingSection serviceId={editingId} />}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Icon URL (https, optional)</label>
              <input
                type="url"
                value={form.iconUrl}
                onChange={(e) => setForm({ ...form, iconUrl: e.target.value })}
                placeholder="https://…/logo.png"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Leave blank to use the built-in icon or the first letter.</p>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Service'}
            </button>
            {error && <p className="text-sm text-rose-600">{error}</p>}
          </form>
        </Modal>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete service?"
          message={
            <>
              Delete <span className="font-medium">{confirmDelete.name}</span>? This action cannot be undone.
            </>
          }
          confirmLabel="Yes, delete"
          danger
          onConfirm={() => handleDelete(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}

      {duplicateNameWarning && (
        <ConfirmDialog
          title="This service name already exists"
          message={
            <>
              {/* Backend's full message explains the conflicting code and the recommended alternative (map the provider onto the existing service instead) — trimmed to drop its trailing API-only instruction, which the "Add anyway" button below already covers. */}
              {duplicateNameWarning.message.split(" If it's genuinely")[0]} Add it anyway only if this is really a different product.
            </>
          }
          confirmLabel="Add anyway"
          onConfirm={handleConfirmDuplicateName}
          onCancel={() => setDuplicateNameWarning(null)}
        />
      )}
    </div>
  );
}

interface FamilyMember {
  id: string;
  code: string;
  name: string;
  basePriceCents: number;
  isActive: boolean;
}

interface Family {
  familyKey: string;
  primaryName: string | null;
  members: FamilyMember[];
}

/**
 * The admin "Families" tab — lists every existing Service.familyKey group
 * (previously only discoverable by opening one member's own "Edit Service"
 * modal) and lets the admin create a new one by searching and picking
 * members directly, instead of hand-typing the same familyKey string into
 * each sibling's form in turn (easy to typo into a non-existent key with
 * no validation catching it).
 */
function FamiliesView({ canMutate }: { canMutate: boolean }) {
  const [families, setFamilies] = useState<Family[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  function load() {
    setLoadError(false);
    fetch('/api/admin/services/families', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('failed'))))
      .then((data: Family[]) => setFamilies(data))
      .catch(() => setLoadError(true));
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex shrink-0 items-center justify-between">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Groups of near-duplicate catalog listings shown as one card on the public Pricing page.
        </p>
        {canMutate && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <PlusIcon width={16} height={16} /> Create Family
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {loadError && <p className="text-sm text-rose-600">Could not load families.</p>}
        {!loadError && !families && <p className="text-sm text-slate-400 dark:text-slate-500">Loading…</p>}
        {families && families.length === 0 && (
          <p className="text-sm text-slate-400 dark:text-slate-500">No families yet — every service stands alone on the Pricing page.</p>
        )}
        <div className="space-y-3">
          {families?.map((f) => (
            <div key={f.familyKey} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <p className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                {f.primaryName ?? <span className="font-mono text-slate-400 dark:text-slate-500">{f.familyKey}</span>}
                <span className="ml-1.5 text-slate-400 dark:text-slate-500">({f.members.length} members)</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {f.members.map((m) => (
                  <span
                    key={m.id}
                    title={m.code}
                    className={`rounded-full border px-2.5 py-1 text-xs ${
                      m.code === f.familyKey
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m.name} — {formatPrice(m.basePriceCents)}
                    {!m.isActive && ' (disabled)'}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {createOpen && (
        <CreateFamilyModal
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            load();
          }}
        />
      )}
    </div>
  );
}

/** Search-and-pick flow for POST /admin/services/families — see FamiliesView's own comment for why this replaces hand-typing a familyKey. */
function CreateFamilyModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<AdminService[]>([]);
  const [selected, setSelected] = useState<Map<string, AdminService>>(new Map());
  const [primaryId, setPrimaryId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!search.trim()) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      fetch(`/api/admin/services?search=${encodeURIComponent(search)}&limit=20`, { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : { items: [] }))
        .then((data: { items: AdminService[] }) => {
          if (!cancelled) setResults(data.items);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  function toggleSelect(s: AdminService) {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(s.id)) {
        next.delete(s.id);
        if (primaryId === s.id) setPrimaryId(null);
      } else {
        next.set(s.id, s);
      }
      return next;
    });
  }

  async function handleCreate() {
    if (!primaryId || selected.size < 2) return;
    setSaving(true);
    setError(null);
    try {
      await mutate(
        '/api/admin/services/families',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ serviceIds: [...selected.keys()], primaryServiceId: primaryId }),
        },
        { loading: 'Creating family…', success: 'Family created.' },
      );
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the family.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Create Family" subtitle="Search and pick at least two services, then choose which one is the primary (its own code becomes the family's key)." onClose={onClose}>
      <div className="space-y-4 text-sm">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Search services</label>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="e.g. Facebook"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          {results.length > 0 && (
            <div className="mt-1.5 max-h-40 space-y-1 overflow-auto rounded-lg border border-slate-200 p-1.5 dark:border-slate-700">
              {results.map((r) => (
                <label key={r.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggleSelect(r)} />
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <span className="shrink-0 font-mono text-xs text-slate-400 dark:text-slate-500">{r.code}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        {selected.size > 0 && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Selected — pick the primary</label>
            <div className="space-y-1">
              {[...selected.values()].map((s) => (
                <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <input type="radio" name="primary" checked={primaryId === s.id} onChange={() => setPrimaryId(s.id)} />
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  <span className="shrink-0 font-mono text-xs text-slate-400 dark:text-slate-500">{s.code}</span>
                  <button type="button" onClick={() => toggleSelect(s)} className="shrink-0 text-xs text-rose-500 hover:text-rose-600">
                    Remove
                  </button>
                </label>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleCreate}
          disabled={saving || selected.size < 2 || !primaryId}
          className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {saving ? 'Creating…' : 'Create Family'}
        </button>
        {error && <p className="text-sm text-rose-600">{error}</p>}
      </div>
    </Modal>
  );
}
