import { render, screen } from '@testing-library/react';
import { FloatingTelegramButton } from './FloatingTelegramButton';

describe('FloatingTelegramButton', () => {
  it('links to the support Telegram profile, opened safely in a new tab', () => {
    render(<FloatingTelegramButton />);

    const link = screen.getByRole('link', { name: /Chat with us on Telegram/i });
    expect(link).toHaveAttribute('href', 'https://t.me/dicesmssupport');
    expect(link).toHaveAttribute('target', '_blank');
    // noopener: the new tab can't reach back into this page via window.opener.
    // noreferrer: this page's URL isn't leaked in the request to t.me.
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
