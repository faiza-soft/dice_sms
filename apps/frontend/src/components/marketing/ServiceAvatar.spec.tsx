import { render } from '@testing-library/react';
import { ServiceAvatar } from './ServiceAvatar';

describe('ServiceAvatar', () => {
  it('shows the Apple brand mark for "Apple ID" (aliased to Apple), not a letter', () => {
    const { container } = render(<ServiceAvatar name="Apple ID" code="apple-id" />);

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
