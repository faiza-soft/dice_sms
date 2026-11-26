'use client';

import { useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { LoadingOverlay } from '@/components/LoadingOverlay';
import { Modal } from '@/components/Modal';
import { TablePagination } from '@/components/TablePagination';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { CheckIcon, EditIcon, PlusIcon, TrashIcon, XIcon } from '@/components/icons';
import { useCurrentRole } from '@/hooks/useCurrentRole';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { formatPrice } from '@/lib/format';
import { mutate } from '@/lib/mutate';
import { Paginated } from '@/lib/pagination';

interface ManualDepositNetwork {
  id: string;
  coin: string;
  network: string;
  address: string;
  qrImageUrl: string | null;
  isActive: boolean;
  displayOrder: number;
}

interface ManualDeposit {
  id: string;
  claimedAmountCents: number;
  approvedAmountCents: number | null;
  txId: string;
  proofImageUrl: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewNote: string | null;
  createdAt: string;
  user: { email: string; fullName: string | null };
  networkCoin: string;
  networkLabel: string;
  networkAddress: string;
}

/** (coin -> its known networks), used to populate the Add/Edit form's dropdowns — "Custom..." always lets an admin type something not listed here. */
const KNOWN_NETWORKS: Record<string, string[]> = {
  BTC: ['Bitcoin'],
  ETH: ['Ethereum (ERC20)'],
  USDT: ['Ethereum (ERC20)', 'BNB Smart Chain (BEP20)', 'Tron (TRC20)', 'Solana', 'Polygon'],
  USDC: ['Ethereum (ERC20)', 'BNB Smart Chain (BEP20)', 'Solana', 'Polygon'],
  LTC: ['Litecoin', 'BNB Smart Chain (BEP20)'],
  BNB: ['BNB Smart Chain (BEP20)', 'BNB Beacon Chain (BEP2)'],
  TRX: ['Tron (TRC20)'],
  SOL: ['Solana'],
  XRP: ['Ripple'],
  DOGE: ['Dogecoin'],
  ADA: ['Cardano'],
  MATIC: ['Polygon'],
  TON: ['The Open Network'],
};
const KNOWN_COINS = Object.keys(KNOWN_NETWORKS);
const CUSTOM = '__custom__';

const STATUS_STYLES: Record<ManualDeposit['status'], string> = {
  PENDING: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400',
  APPROVED: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
  REJECTED: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400',
};

/**
 * Two independent sections on one page: the admin-managed address book
 * (ManualDepositNetwork — what AddFundsModal shows a customer when
 * SiteSetting.depositMode === 'manual') and the review queue for the
 * self-reported claims that flow produces (ManualDeposit — no webhook
 * exists for this, so approving here IS the only balance credit).
 */
export function AdminManualDepositsClient({
  initialNetworks,
  initialDeposits,
}: {
  initialNetworks: ManualDepositNetwork[];
  initialDeposits: Paginated<ManualDeposit>;
}) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';

  const [view, setView] = useState<'requests' | 'accounts'>('requests');
  const [networks, setNetworks] = useState(initialNetworks);
  const [networkModalOpen, setNetworkModalOpen] = useState(false);
  const [editingNetwork, setEditingNetwork] = useState<ManualDepositNetwork | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState<ManualDepositNetwork | null>(null);

  const [statusFilter, setStatusFilter] = useState('PENDING');
  const {
    items: deposits,
    total,
    pageCount,
    page,
    setPage,
    limit,
    setLimit,
    loading,
    refetch: fetchDeposits,
  } = usePaginatedList<ManualDeposit>('/api/admin/manual-deposits', initialDeposits, { status: statusFilter });

  const [rejecting, setRejecting] = useState<ManualDeposit | null>(null);
  const [approving, setApproving] = useState<ManualDeposit | null>(null);

  async function refreshNetworks() {
    const res = await fetch('/api/admin/manual-deposit-networks', { cache: 'no-store' });
    if (res.ok) setNetworks(await res.json());
  }

  async function handleSaveNetwork(data: {
    id?: string;
    coin: string;
    network: string;
    address: string;
    qrImageUrl: string;
  }) {
    const body = { coin: data.coin, network: data.network, address: data.address, qrImageUrl: data.qrImageUrl || undefined };
    await mutate(
      data.id ? `/api/admin/manual-deposit-networks/${data.id}` : '/api/admin/manual-deposit-networks',
      {
        method: data.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      { loading: 'Saving…', success: 'Saved.' },
    );
    setNetworkModalOpen(false);
    setEditingNetwork(null);
    await refreshNetworks();
  }

  async function toggleNetworkActive(n: ManualDepositNetwork) {
    try {
      await mutate(`/api/admin/manual-deposit-networks/${n.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !n.isActive }),
      });
    } catch {
      return;
    }
    await refreshNetworks();
  }

  async function handleDeactivate(n: ManualDepositNetwork) {
    setConfirmDeactivate(null);
    try {
      await mutate(`/api/admin/manual-deposit-networks/${n.id}`, { method: 'DELETE' }, { loading: 'Removing…', success: 'Removed.' });
    } catch {
      return;
    }
    await refreshNetworks();
  }

  async function handleApprove(d: ManualDeposit, approvedAmountCents: number) {
    try {
      await mutate(
        `/api/admin/manual-deposits/${d.id}/review`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision: 'APPROVED', approvedAmountCents }),
        },
        { loading: 'Approving…', success: 'Approved — balance credited.' },
      );
    } catch {
      return;
    }
    setApproving(null);
    fetchDeposits({ silent: true });
  }

  async function handleReject(d: ManualDeposit, note: string) {
    try {
      await mutate(
        `/api/admin/manual-deposits/${d.id}/review`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision: 'REJECTED', note: note || undefined }),
        },
        { loading: 'Rejecting…', success: 'Rejected.' },
      );
    } catch {
      return;
    }
    setRejecting(null);
    fetchDeposits({ silent: true });
  }

  return (
    <div>
      <DashboardPageHeader
        title="Manual Deposits"
        subtitle="Admin-managed crypto addresses shown when Settings > General > Deposit mode is set to Manual, and the review queue for what customers claim they sent."
      />

      <div className="mb-4 flex gap-4 border-b border-slate-200 text-sm dark:border-slate-700">
        <button
          onClick={() => setView('requests')}
          className={
            view === 'requests'
              ? 'border-b-2 border-indigo-600 pb-2 font-medium text-slate-900 dark:text-slate-100'
              : 'pb-2 text-slate-500 dark:text-slate-400'
          }
        >
          Requests
        </button>
        <button
          onClick={() => setView('accounts')}
          className={
            view === 'accounts'
              ? 'border-b-2 border-indigo-600 pb-2 font-medium text-slate-900 dark:text-slate-100'
              : 'pb-2 text-slate-500 dark:text-slate-400'
          }
        >
          Accounts
        </button>
      </div>

      <div className="space-y-6">
        {view === 'accounts' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Deposit Addresses</h2>
            {canMutate && (
              <button
                onClick={() => setNetworkModalOpen(true)}
                className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <PlusIcon width={13} height={13} /> Add Network
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {networks.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-3 ${n.isActive ? 'border-slate-200 dark:border-slate-800' : 'border-slate-100 opacity-50 dark:border-slate-800/60'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{n.coin}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{n.network}</p>
                  </div>
                  {n.qrImageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={n.qrImageUrl} alt="" width={40} height={40} className="shrink-0 rounded border border-slate-200 dark:border-slate-700" />
                  )}
                </div>
                <p className="mt-2 truncate font-mono text-xs text-slate-500 dark:text-slate-400" title={n.address}>
                  {n.address}
                </p>
                {canMutate && (
                  <div className="mt-3 flex items-center justify-between">
                    <ToggleSwitch checked={n.isActive} onChange={() => toggleNetworkActive(n)} label={n.isActive ? 'Disable' : 'Enable'} />
                    <span className="inline-flex items-center gap-2">
                      <button
                        onClick={() => setEditingNetwork(n)}
                        title="Edit"
                        aria-label="Edit"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
                      >
                        <EditIcon width={14} height={14} />
                      </button>
                      <button
                        onClick={() => setConfirmDeactivate(n)}
                        title="Remove"
                        aria-label="Remove"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                      >
                        <TrashIcon width={14} height={14} />
                      </button>
                    </span>
                  </div>
                )}
              </div>
            ))}
            {networks.length === 0 && (
              <p className="col-span-full py-4 text-center text-sm text-slate-400 dark:text-slate-500">
                No deposit addresses yet — add one so Manual deposit mode has something to show.
              </p>
            )}
          </div>
        </div>
        )}

        {view === 'requests' && (
        <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Requests</h2>
            <div className="flex gap-1">
              {(['PENDING', 'APPROVED', 'REJECTED', ''] as const).map((s) => (
                <button
                  key={s || 'ALL'}
                  onClick={() => {
                    setStatusFilter(s);
                    setPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                    statusFilter === s
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                  }`}
                >
                  {s || 'All'}
                </button>
              ))}
            </div>
          </div>
          <div className="relative min-h-0 flex-1 overflow-auto">
            {loading && <LoadingOverlay />}
            <table className="w-full min-w-[760px] text-sm">
              <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
                <tr>
                  <th className="pb-2 font-medium">Customer</th>
                  <th className="pb-2 font-medium">Network</th>
                  <th className="pb-2 font-medium">Claimed</th>
                  <th className="pb-2 font-medium">TxID</th>
                  <th className="pb-2 font-medium">Proof</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Submitted</th>
                  <th className="pb-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {deposits.map((d) => (
                  <tr key={d.id} className="border-t border-slate-100 align-top dark:border-slate-800">
                    <td className="py-2 text-slate-900 dark:text-slate-100">{d.user.fullName || d.user.email}</td>
                    <td className="py-2 max-w-[180px] text-slate-600 dark:text-slate-400">
                      <div>
                        {d.networkCoin} <span className="text-slate-400 dark:text-slate-500">({d.networkLabel})</span>
                      </div>
                      <div className="truncate font-mono text-xs text-slate-400 dark:text-slate-500" title={d.networkAddress}>
                        {d.networkAddress}
                      </div>
                    </td>
                    <td className="py-2 font-medium text-slate-900 dark:text-slate-100">
                      {formatPrice(d.claimedAmountCents)}
                      {d.approvedAmountCents !== null && d.approvedAmountCents !== d.claimedAmountCents && (
                        <span className="ml-1.5 block text-xs font-normal text-emerald-600 dark:text-emerald-400">
                          credited {formatPrice(d.approvedAmountCents)}
                        </span>
                      )}
                    </td>
                    <td className="py-2 max-w-[160px] truncate font-mono text-xs text-slate-500 dark:text-slate-400" title={d.txId}>
                      {d.txId}
                    </td>
                    <td className="py-2">
                      <a href={d.proofImageUrl} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={d.proofImageUrl} alt="Payment proof" width={40} height={40} className="rounded border border-slate-200 object-cover dark:border-slate-700" />
                      </a>
                    </td>
                    <td className="py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[d.status]}`}>{d.status}</span>
                    </td>
                    <td className="py-2 text-slate-500 dark:text-slate-400" suppressHydrationWarning>
                      {new Date(d.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {d.status === 'PENDING' && canMutate && (
                        <span className="inline-flex items-center gap-1">
                          <button
                            onClick={() => setApproving(d)}
                            title="Approve"
                            aria-label="Approve"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-emerald-400"
                          >
                            <CheckIcon width={15} height={15} />
                          </button>
                          <button
                            onClick={() => setRejecting(d)}
                            title="Reject"
                            aria-label="Reject"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                          >
                            <XIcon width={15} height={15} />
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {deposits.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No requests in this view.</p>
            )}
          </div>
          <div className="mt-3 shrink-0">
            <TablePagination page={page} pageCount={pageCount} totalItems={total} onPageChange={setPage} pageSize={limit} onPageSizeChange={setLimit} />
          </div>
        </div>
        )}
      </div>

      {confirmDeactivate && (
        <ConfirmDialog
          title="Remove this address?"
          message={
            <>
              This hides <span className="font-medium">{confirmDeactivate.coin} ({confirmDeactivate.network})</span> from customers immediately. Past
              requests against it are kept, not deleted.
            </>
          }
          confirmLabel="Yes, remove"
          danger
          onConfirm={() => handleDeactivate(confirmDeactivate)}
          onCancel={() => setConfirmDeactivate(null)}
        />
      )}

      {(networkModalOpen || editingNetwork) && (
        <NetworkFormModal
          network={editingNetwork}
          onClose={() => {
            setNetworkModalOpen(false);
            setEditingNetwork(null);
          }}
          onSubmit={handleSaveNetwork}
        />
      )}

      {rejecting && <RejectModal deposit={rejecting} onClose={() => setRejecting(null)} onSubmit={(note) => handleReject(rejecting, note)} />}

      {approving && (
        <ApproveModal
          deposit={approving}
          onClose={() => setApproving(null)}
          onSubmit={(approvedAmountCents) => handleApprove(approving, approvedAmountCents)}
        />
      )}
    </div>
  );
}

function NetworkFormModal({
  network,
  onClose,
  onSubmit,
}: {
  network: ManualDepositNetwork | null;
  onClose: () => void;
  onSubmit: (data: { id?: string; coin: string; network: string; address: string; qrImageUrl: string }) => Promise<void>;
}) {
  // Adding (network === null): default to a real known coin/network so both
  // dropdowns show their real list right away — Custom is an escape hatch,
  // not the obvious first option an admin adding a normal coin ever needs.
  const knownCoin = network
    ? KNOWN_COINS.includes(network.coin)
      ? network.coin
      : CUSTOM
    : KNOWN_COINS[0];
  const [coinChoice, setCoinChoice] = useState(knownCoin);
  const [customCoin, setCustomCoin] = useState(knownCoin === CUSTOM ? (network?.coin ?? '') : '');
  const coin = coinChoice === CUSTOM ? customCoin : coinChoice;

  const knownNetworksForCoin = KNOWN_NETWORKS[coin] ?? [];
  const knownNetwork = network
    ? knownNetworksForCoin.includes(network.network)
      ? network.network
      : CUSTOM
    : (knownNetworksForCoin[0] ?? CUSTOM);
  const [networkChoice, setNetworkChoice] = useState(knownNetwork);
  const [customNetwork, setCustomNetwork] = useState(knownNetwork === CUSTOM ? (network?.network ?? '') : '');
  const networkName = networkChoice === CUSTOM ? customNetwork : networkChoice;

  const [address, setAddress] = useState(network?.address ?? '');
  const [qrImageUrl, setQrImageUrl] = useState(network?.qrImageUrl ?? '');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await mutate('/api/admin/manual-deposit-networks/upload-image', { method: 'POST', body: formData });
      const data = await res.json();
      setQrImageUrl(data.url);
    } catch {
      // mutate() already showed the error toast.
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!coin || !networkName || !address) {
      setError('Coin, network, and address are all required.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ id: network?.id, coin, network: networkName, address, qrImageUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={network ? 'Edit Network' : 'Add Network'} subtitle="Matches a Binance-style deposit card — coin, network, address, and an optional QR code." onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Coin</label>
            <select
              value={coinChoice}
              onChange={(e) => {
                const nextCoin = e.target.value;
                setCoinChoice(nextCoin);
                setNetworkChoice((KNOWN_NETWORKS[nextCoin] ?? [])[0] ?? CUSTOM);
                setCustomNetwork('');
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {KNOWN_COINS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value={CUSTOM}>Custom…</option>
            </select>
            {coinChoice === CUSTOM && (
              <input
                value={customCoin}
                onChange={(e) => setCustomCoin(e.target.value.toUpperCase())}
                placeholder="e.g. BCH"
                maxLength={20}
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            )}
          </div>
          <div>
            <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Network</label>
            <select
              value={networkChoice}
              onChange={(e) => setNetworkChoice(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {knownNetworksForCoin.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
              <option value={CUSTOM}>Custom…</option>
            </select>
            {networkChoice === CUSTOM && (
              <input
                value={customNetwork}
                onChange={(e) => setCustomNetwork(e.target.value)}
                placeholder="e.g. Avalanche C-Chain"
                maxLength={100}
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            )}
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Address</label>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            maxLength={200}
            required
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">QR code image</label>
          <div className="flex items-center gap-3">
            {qrImageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrImageUrl} alt="" width={56} height={56} className="rounded border border-slate-200 dark:border-slate-700" />
            )}
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="text-sm text-slate-600 dark:text-slate-400" />
          </div>
          {uploading && <p className="mt-1 text-xs text-slate-400">Uploading…</p>}
        </div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || uploading}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {submitting ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RejectModal({
  deposit,
  onClose,
  onSubmit,
}: {
  deposit: ManualDeposit;
  onClose: () => void;
  onSubmit: (note: string) => Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit(note);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title="Reject this deposit?"
      subtitle={`${deposit.user.fullName || deposit.user.email} claimed ${formatPrice(deposit.claimedAmountCents)} on ${deposit.networkCoin} (${deposit.networkLabel}). No balance is credited.`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Reason (shown to the customer, optional)</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="e.g. No matching transaction found on-chain for this amount/address."
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500 disabled:opacity-50"
          >
            {submitting ? 'Rejecting…' : 'Reject'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ApproveModal({
  deposit,
  onClose,
  onSubmit,
}: {
  deposit: ManualDeposit;
  onClose: () => void;
  onSubmit: (approvedAmountCents: number) => Promise<void>;
}) {
  const [amount, setAmount] = useState((deposit.claimedAmountCents / 100).toFixed(2));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amountCents = Math.round(Number(amount) * 100);
  const amountValid = Number.isFinite(amountCents) && amountCents > 0;
  // Flags a likely typo (e.g. an extra digit) rather than a genuine
  // on-chain-amount correction — doesn't block the submit, since a real
  // correction can legitimately be this far off (a near-empty payment).
  const deviatesSignificantly =
    amountValid && Math.abs(amountCents - deposit.claimedAmountCents) / deposit.claimedAmountCents > 0.2;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!amountValid) return;
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(amountCents);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not approve.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title="Approve this deposit?"
      subtitle={`${deposit.user.fullName || deposit.user.email} claimed ${formatPrice(deposit.claimedAmountCents)} on ${deposit.networkCoin} (${deposit.networkLabel}).`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Amount to credit (USD)</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 dark:text-slate-500">$</span>
            <input
              type="number"
              min={0.01}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-6 pr-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            Pre-filled with what the customer claimed — correct it here if the real amount received (e.g. on-chain) was different. This is the exact amount credited to their balance.
          </p>
          {deviatesSignificantly && (
            <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
              This is quite different from the claimed {formatPrice(deposit.claimedAmountCents)} — double-check it isn&apos;t a typo before approving.
            </p>
          )}
        </div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!amountValid || submitting}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting ? 'Approving…' : `Approve & Credit $${amountValid ? (amountCents / 100).toFixed(2) : '0.00'}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
