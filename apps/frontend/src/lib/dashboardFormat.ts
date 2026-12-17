export { formatPrice } from './format';

export interface ServiceOption {
  code: string;
  name: string;
  priceCents: number;
  /** Daily price for long-term rental — unset/0 means this service doesn't offer LTR. */
  ltrDailyPriceCents?: number | null;
  /** Minutes before an unfulfilled short-term rental auto-refunds — real per-service value, not a fixed window. */
  rentMinutes: number;
}

export interface CountryOption {
  code: string;
  name: string;
  /** Provider-reported, approximate — omitted entirely rather than shown as a guess when the provider doesn't report one. */
  availableCount?: number;
}

export interface SmsCode {
  code: string;
  fullText: string | null;
  receivedAt: string;
}

export interface Rental {
  id: string;
  serviceName: string;
  /** Lets a row's "Renew" action re-POST /rentals for the exact same service without a name→code lookup. */
  serviceCode: string;
  /** Only sent to users an admin allowed to see provider codes. */
  providerCode?: string | null;
  phoneNumber: string;
  code: string | null;
  /** Every code received on this rental, oldest first — usually 0 or 1 entry today. */
  smsCodes: SmsCode[];
  status: 'WAITING' | 'RECEIVED' | 'CANCELLED' | 'EXPIRED' | 'FINISHED';
  costCents: number;
  /** Whether this rental's service supports requesting another code on the same number (see the "Get another code" action) — always false for LTR. */
  multipleSms: boolean;
  /** Long-term rental — billed costCents per day instead of once on code receipt, kept alive for repeat use. */
  isLtr: boolean;
  /** Only meaningful when isLtr is true — whether the next daily charge will happen automatically. */
  autoRenew: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface Transaction {
  id: string;
  type: string;
  amountCents: number;
  balanceAfterCents: number;
  createdAt: string;
  meta?: {
    service?: string;
    rentalId?: string;
    toEmail?: string;
    fromEmail?: string;
    gatewayPaymentId?: string;
    /** e.g. 'usdttrc20' / 'btc' — only present on deposits recorded after this was captured. */
    payCurrency?: string;
  } | null;
}

export interface TransactionCounts {
  all: number;
  deposits: number;
  rentals: number;
  refunds: number;
  referrals: number;
}

export interface WalletData {
  balanceCents: number;
  transactions: Transaction[];
  totalDepositedCents: number;
  totalSpentCents: number;
  transactionCounts: TransactionCounts;
}

export const CHARGED_STATUSES = new Set(['RECEIVED', 'FINISHED']);

export const TX_LABELS: Record<string, string> = {
  DEPOSIT: 'Crypto Deposit',
  TRANSFER_IN: 'Transfer Received',
  TRANSFER_OUT: 'Transfer Sent',
  RENTAL_CHARGE: 'Rental Charge',
  RENTAL_REFUND: 'Rental Refund',
  REFERRAL_COMMISSION: 'Referral Commission',
  ADMIN_ADJUSTMENT: 'Balance Adjustment',
};

export const STATUS_STYLES: Record<Rental['status'], string> = {
  WAITING: 'bg-amber-50 text-amber-600',
  RECEIVED: 'bg-emerald-50 text-emerald-600',
  CANCELLED: 'bg-slate-100 text-slate-500',
  EXPIRED: 'bg-slate-100 text-slate-500',
  FINISHED: 'bg-indigo-50 text-indigo-600',
};

/** Dot + short-label styling for the Rentals table's Status column. */
export const STATUS_DOT_STYLES: Record<Rental['status'], { dot: string; text: string; label: string }> = {
  WAITING: { dot: 'bg-amber-500', text: 'text-amber-600', label: 'Waiting' },
  // "Active"/"Completed" (the old labels here) read as lifecycle states
  // unrelated to what actually happened — this way the label always
  // answers "did the code arrive or not", the only thing that matters to
  // the renter, matching the raw RentalStatus name so it's never a second
  // vocabulary to learn on top of the one used everywhere else (SMS
  // Received column, LTR badge, etc).
  RECEIVED: { dot: 'bg-emerald-500', text: 'text-emerald-600', label: 'Received' },
  FINISHED: { dot: 'bg-violet-500', text: 'text-violet-600', label: 'Finished' },
  CANCELLED: { dot: 'bg-rose-500', text: 'text-rose-600', label: 'Cancelled' },
  EXPIRED: { dot: 'bg-rose-500', text: 'text-rose-600', label: 'Expired' },
};

/**
 * A plain M:SS wraps around into unreadable triple/quadruple digits once
 * expiresAt is a day away (LTR rentals run on a 24h cycle, see
 * ltr-billing.cron.ts) — "1439:58" instead of "23h 59m". Switches to
 * day/hour/minute granularity past an hour, and drops seconds once they
 * stop being the useful unit (nobody needs second-level precision on a
 * days-away renewal).
 */
export function formatTimeLeft(expiresAt: string, now: number) {
  const diffMs = new Date(expiresAt).getTime() - now;
  if (diffMs <= 0) return 'Expired';
  const totalSec = Math.floor(diffMs / 1000);

  if (totalSec < 3600) {
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
  }

  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  return days > 0 ? `${days}d ${hours}h ${minutes}m` : `${hours}h ${minutes}m`;
}

/** "42s" under a minute, "2m 15s" past it — shared by the Timer column on the dashboard and full Rentals table. */
export function formatDurationSeconds(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}m ${rest}s`;
}
