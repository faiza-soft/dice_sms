import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Modal } from './Modal';

/**
 * Shared by every dialog in the app — covers the three ways a modal is
 * supposed to close (X button, Escape key, backdrop click) and the one
 * way it must NOT (clicking inside the card itself, which the component
 * stops from bubbling to the backdrop's own onClick).
 */
describe('Modal', () => {
  it('renders the title and children', () => {
    render(
      <Modal title="Edit Provider" onClose={jest.fn()}>
        <p>Form contents</p>
      </Modal>,
    );
    expect(screen.getByText('Edit Provider')).toBeInTheDocument();
    expect(screen.getByText('Form contents')).toBeInTheDocument();
  });

  it('calls onClose when the X button is clicked', async () => {
    const onClose = jest.fn();
    render(
      <Modal title="Edit Provider" onClose={onClose}>
        <p>Body</p>
      </Modal>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose on Escape', async () => {
    const onClose = jest.fn();
    render(
      <Modal title="Edit Provider" onClose={onClose}>
        <p>Body</p>
      </Modal>,
    );
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when the backdrop (outside the card) is clicked', async () => {
    const onClose = jest.fn();
    render(
      <Modal title="Edit Provider" onClose={onClose}>
        <p>Body</p>
      </Modal>,
    );
    // The dialog itself has role="dialog" — its parent is the backdrop.
    const backdrop = screen.getByRole('dialog').parentElement!;
    await userEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does NOT call onClose when clicking inside the card content', async () => {
    const onClose = jest.fn();
    render(
      <Modal title="Edit Provider" onClose={onClose}>
        <p>Body text</p>
      </Modal>,
    );
    await userEvent.click(screen.getByText('Body text'));
    expect(onClose).not.toHaveBeenCalled();
  });
});
