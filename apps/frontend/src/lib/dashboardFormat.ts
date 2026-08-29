export { formatPrice } from './format';

export interface ServiceOption {
  code: string;
  name: string;
  priceCents: number;
}

export interface Rental {
  id: string;
  serviceName: string;
  phoneNumber: string;
  code: string | null;
  status: 'WAITING' | 'RECEIVED' | 'CANCELLED' | 'EXPIRED' | 'FINISHED';
  costCents: number;
  expiresAt: string;
  createdAt: string;
}

export interface Transaction {
  id: string;
  type: string;
  amountCents: number;
  balanceAfterCents: number;
  createdAt: string;
  meta?: { service?: string; rentalId?: string; toEmail?: string; fromEmail?: string } | null;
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

export function formatTimeLeft(expiresAt: string, now: number) {
  const diffMs = new Date(expiresAt).getTime() - now;
  if (diffMs <= 0) return 'Expired';
  const totalSec = Math.floor(diffMs / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}
