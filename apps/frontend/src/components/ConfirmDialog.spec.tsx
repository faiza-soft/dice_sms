import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmDialog } from './ConfirmDialog';

/**
 * Shared by every destructive/hard-to-reverse admin action (Delete,
 * Deactivate, ...) — a wiring bug here (wrong handler on the wrong button)
 * would mean either "Cancel" does the destructive thing or "Yes" does
 * nothing, so this checks the click wiring explicitly rather than just
 * that the labels render.
 */
describe('ConfirmDialog', () => {
  it('renders the title and message', () => {
    render(
      <ConfirmDialog title="Delete provider?" message="This can't be undone." onConfirm={jest.fn()} onCancel={jest.fn()} />,
    );
    expect(screen.getByText('Delete provider?')).toBeInTheDocument();
    expect(screen.getByText("This can't be undone.")).toBeInTheDocument();
  });

  it('calls onConfirm, not onCancel, when the confirm button is clicked', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    render(<ConfirmDialog title="Delete?" message="Sure?" onConfirm={onConfirm} onCancel={onCancel} />);

    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('calls onCancel, not onConfirm, when the cancel button is clicked', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    render(<ConfirmDialog title="Delete?" message="Sure?" onConfirm={onConfirm} onCancel={onCancel} />);

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('uses custom confirm/cancel labels when given', () => {
    render(
      <ConfirmDialog
        title="Deactivate provider?"
        message="Stops new rentals from using it."
        confirmLabel="Deactivate"
        cancelLabel="Keep active"
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keep active' })).toBeInTheDocument();
  });

  it('applies the danger (red) style only when danger is true', () => {
    const { rerender } = render(
      <ConfirmDialog title="Delete?" message="Sure?" danger onConfirm={jest.fn()} onCancel={jest.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Yes' })).toHaveClass('bg-rose-600');

    rerender(<ConfirmDialog title="Deactivate?" message="Sure?" onConfirm={jest.fn()} onCancel={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Yes' })).toHaveClass('bg-indigo-600');
  });
});
