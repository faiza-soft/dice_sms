'use client';

import { Modal } from './Modal';

interface ConfirmDialogProps {
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button for destructive/hard-to-reverse actions (e.g. Delete). Plain indigo otherwise (e.g. toggling a provider Active/Inactive — reversible, but still a real operational change worth a deliberate click). */
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * A Yes/Cancel step in front of an action the caller doesn't want to fire
 * on a single accidental click — built on the shared Modal (so it gets the
 * same focus-trap/Escape/backdrop-click behavior as every other dialog in
 * the app) rather than the browser's native `confirm()`, which can't be
 * styled and looks out of place next to everything else here.
 */
export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Yes',
  cancelLabel = 'Cancel',
  danger,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal title={title} onClose={onCancel}>
      <div className="space-y-4 text-sm">
        <p className="text-slate-600 dark:text-slate-300">{message}</p>
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className={`rounded-lg px-4 py-2 font-medium text-white ${
              danger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-indigo-600 hover:bg-indigo-500'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
