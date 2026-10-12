import { render } from '@testing-library/react';
import { ServiceAvatar } from './ServiceAvatar';

describe('ServiceAvatar', () => {
  it('shows the Apple brand mark for "Apple ID" (aliased to Apple), not a letter', () => {
    const { container } = render(<ServiceAvatar name="Apple ID" code="apple-id" />);

    expect(container.querySelector('svg path')).not.toBeNull();
    expect(container.textContent).toBe('');
  });

  it('shows the Facebook brand mark for "Facebook New" (aliased to Facebook), not a letter', () => {
    // Renamed from "Facebook新" (whose Chinese "new" character gets stripped
    // by serviceIconKey's a-z0-9 filter, landing on "facebook" with no alias
    // needed) to the English "Facebook New" — "facebooknew" has no built-in
    // mark without this alias, so it fell back to a plain "F" letter tile.
    const { container } = render(<ServiceAvatar name="Facebook New" code="facebook-0544" />);

    expect(container.querySelector('svg path')).not.toBeNull();
    expect(container.textContent).toBe('');
  });

  it('still falls back to the first letter for a service with no known mark', () => {
    const { container } = render(<ServiceAvatar name="Zzzqqq Service" code="zzzqqq" />);

    expect(container.querySelector('svg path')).toBeNull();
    expect(container.textContent).toBe('Z');
  });

  it('uses the admin-set icon URL over the built-in mark', () => {
    const { container } = render(
      <ServiceAvatar name="Apple ID" code="apple-id" iconUrl="https://example.com/logo.png" />,
    );

    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://example.com/logo.png');
    expect(container.querySelector('svg path')).toBeNull();
  });
});
