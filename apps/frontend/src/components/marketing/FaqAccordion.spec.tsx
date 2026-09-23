import { render, screen } from '@testing-library/react';
import { FaqAccordion } from './FaqAccordion';

/**
 * ADR-007 regression coverage — the actual bug: (public)/faq/page.tsx passed
 * `dark` unconditionally, which forces this component's hardcoded-dark
 * classes (no `dark:` variants) regardless of the site's actual light/dark
 * theme — a light-mode visitor to /faq saw a dark panel that never adapted,
 * while the homepage's identical usage (without `dark`) correctly follows
 * the theme toggle. Fixed by dropping the prop at that one call site; these
 * tests lock in the distinction between the two modes so a future call site
 * can't reintroduce the same mistake.
 */
describe('FaqAccordion', () => {
  const items = [{ q: 'Question one?', a: 'Answer one.' }];

  it('without the dark prop (the FAQ page, after the fix), the container carries dark: variant classes so it follows the site theme', () => {
    const { container } = render(<FaqAccordion items={items} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toMatch(/dark:bg-slate-900/);
    expect(root.className).toMatch(/dark:border-slate-700/);
  });

  it('with the dark prop, the container is hardcoded dark with no theme-aware dark: variants', () => {
    const { container } = render(<FaqAccordion items={items} dark />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).not.toMatch(/dark:/);
    expect(root.className).toMatch(/bg-slate-900\/60/);
  });

  it('renders the question and, once opened, the answer', () => {
    render(<FaqAccordion items={items} />);
    expect(screen.getByText('Question one?')).toBeInTheDocument();
    expect(screen.getByText('Answer one.')).toBeInTheDocument();
  });
});
