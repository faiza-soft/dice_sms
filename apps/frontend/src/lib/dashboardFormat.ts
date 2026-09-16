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
  phoneNumber: string;
  code: string | null;
  /** Every code received on this rental, oldest first — usually 0 or 1 entry today. */
  smsCodes: SmsCode[];
  status: 'WAITING' | 'RECEIVED' | 'CANCELLED' | 'EXPIRED' | 'FINISHED';
  costCents: number;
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
  RECEIVED: { dot: 'bg-emerald-500', text: 'text-emerald-600', label: 'Active' },
  FINISHED: { dot: 'bg-violet-500', text: 'text-violet-600', label: 'Completed' },
  CANCELLED: { dot: 'bg-rose-500', text: 'text-rose-600', label: 'Cancelled' },
  EXPIRED: { dot: 'bg-rose-500', text: 'text-rose-600', label: 'Expired' },
};

export function formatTimeLeft(expiresAt: string, now: number) {
  const diffMs = new Date(expiresAt).getTime() - now;
  if (diffMs <= 0) return 'Expired';
  const totalSec = Math.floor(diffMs / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}
