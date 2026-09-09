import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchInput } from './SearchInput';

/**
 * Used on every list page in the app (admin and client dashboards alike).
 * The two things worth a bug report if wrong: Enter actually submits (not
 * every keystroke re-searching), and the clear button's visibility rule
 * (only when there's something to clear).
 */
describe('SearchInput', () => {
  it('calls onChange with the typed value', async () => {
    const onChange = jest.fn();
    render(<SearchInput value="" onChange={onChange} placeholder="Search..." />);
    await userEvent.type(screen.getByPlaceholderText('Search...'), 'a');
    expect(onChange).toHaveBeenCalledWith('a');
  });

  it('submits on Enter when onSubmit is given (form mode)', async () => {
    const onSubmit = jest.fn((e: React.FormEvent) => e.preventDefault());
    render(<SearchInput value="craigslist" onChange={jest.fn()} placeholder="Search..." onSubmit={onSubmit} />);
    await userEvent.type(screen.getByPlaceholderText('Search...'), '{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('renders no <form> at all when onSubmit is omitted', () => {
    const { container } = render(<SearchInput value="" onChange={jest.fn()} placeholder="Search..." />);
    expect(container.querySelector('form')).toBeNull();
  });

  it('never shows a clear button when onClear is not provided, even with a value', () => {
    render(<SearchInput value="something" onChange={jest.fn()} placeholder="Search..." />);
    expect(screen.queryByLabelText('Clear search')).not.toBeInTheDocument();
  });

  it('hides the clear button when the value is empty, even with onClear provided', () => {
    render(<SearchInput value="" onChange={jest.fn()} placeholder="Search..." onClear={jest.fn()} />);
    expect(screen.queryByLabelText('Clear search')).not.toBeInTheDocument();
  });

  it('shows the clear button and calls onClear when both value and onClear are present', async () => {
    const onClear = jest.fn();
    render(<SearchInput value="something" onChange={jest.fn()} placeholder="Search..." onClear={onClear} />);
    const clearButton = screen.getByLabelText('Clear search');
    expect(clearButton).toBeInTheDocument();
    await userEvent.click(clearButton);
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
