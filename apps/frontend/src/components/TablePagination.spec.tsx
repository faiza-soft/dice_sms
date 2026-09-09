import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TablePagination } from './TablePagination';

/**
 * Shared by every admin/client listing table — the "Showing X–Y of Z" math
 * and the page-input clamp-and-commit logic are the two places a bug here
 * would actually mislead someone (wrong range shown, or typing a page
 * number that silently jumps somewhere unintended).
 */
describe('TablePagination', () => {
  it('renders nothing when there are no items at all', () => {
    const { container } = render(
      <TablePagination page={1} pageCount={1} totalItems={0} onPageChange={jest.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('computes "Showing X–Y of Z" from page/pageSize, capping the end at totalItems', () => {
    render(<TablePagination page={2} pageCount={3} totalItems={45} pageSize={20} onPageChange={jest.fn()} />);
    // page 2 of size 20 -> items 21-40 of 45
    expect(screen.getByText(/Showing 21–40 of 45 results/)).toBeInTheDocument();
  });

  it('caps the end of the range at totalItems on the last, partial page', () => {
    render(<TablePagination page={3} pageCount={3} totalItems={45} pageSize={20} onPageChange={jest.fn()} />);
    // page 3 of size 20 would be 41-60, but only 45 exist
    expect(screen.getByText(/Showing 41–45 of 45 results/)).toBeInTheDocument();
  });

  it('shows the full 1–total range when pageSize is not given', () => {
    render(<TablePagination page={1} pageCount={1} totalItems={7} onPageChange={jest.fn()} />);
    expect(screen.getByText(/Showing 1–7 of 7 results/)).toBeInTheDocument();
  });

  it('disables Previous on the first page and Next on the last page', () => {
    render(<TablePagination page={1} pageCount={1} totalItems={5} onPageChange={jest.fn()} />);
    expect(screen.getByLabelText('Previous page')).toBeDisabled();
    expect(screen.getByLabelText('Next page')).toBeDisabled();
  });

  it('calls onPageChange with page-1/page+1 from Previous/Next when not at a boundary', async () => {
    const onPageChange = jest.fn();
    render(<TablePagination page={2} pageCount={3} totalItems={60} onPageChange={onPageChange} />);

    await userEvent.click(screen.getByLabelText('Previous page'));
    expect(onPageChange).toHaveBeenCalledWith(1);

    await userEvent.click(screen.getByLabelText('Next page'));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it('commits a typed page number on blur', async () => {
    const onPageChange = jest.fn();
    render(<TablePagination page={1} pageCount={5} totalItems={100} onPageChange={onPageChange} />);

    const input = screen.getByLabelText('Page number');
    await userEvent.clear(input);
    await userEvent.type(input, '3');
    await userEvent.tab(); // blur

    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it('clamps an out-of-range typed page number to the valid bounds', async () => {
    const onPageChange = jest.fn();
    render(<TablePagination page={1} pageCount={5} totalItems={100} onPageChange={onPageChange} />);

    const input = screen.getByLabelText('Page number');
    await userEvent.clear(input);
    await userEvent.type(input, '999');
    await userEvent.tab();

    expect(onPageChange).toHaveBeenCalledWith(5); // clamped to pageCount
  });

  it('does not call onPageChange when the committed value equals the current page', async () => {
    const onPageChange = jest.fn();
    render(<TablePagination page={2} pageCount={5} totalItems={100} onPageChange={onPageChange} />);

    const input = screen.getByLabelText('Page number');
    await userEvent.clear(input);
    await userEvent.type(input, '2');
    await userEvent.tab();

    expect(onPageChange).not.toHaveBeenCalled();
  });

  it('calls onPageSizeChange with a number when a new page size is picked', async () => {
    const onPageSizeChange = jest.fn();
    render(
      <TablePagination
        page={1}
        pageCount={5}
        totalItems={100}
        pageSize={20}
        onPageChange={jest.fn()}
        onPageSizeChange={onPageSizeChange}
      />,
    );

    await userEvent.selectOptions(screen.getByLabelText('Rows per page'), '50');
    expect(onPageSizeChange).toHaveBeenCalledWith(50);
  });
});
