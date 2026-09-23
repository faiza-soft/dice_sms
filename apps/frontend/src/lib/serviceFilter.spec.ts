import { filterServices, getServiceCategories } from './serviceFilter';

/**
 * ADR-007 — extracted from HomePricingGrid.tsx and PricingPageGrid.tsx,
 * which previously each carried an identical copy of this logic.
 */
describe('serviceFilter', () => {
  const services = [
    { code: 'wa', name: 'WhatsApp', category: 'Messaging' },
    { code: 'tg', name: 'Telegram', category: 'Messaging' },
    { code: 'gm', name: 'Google', category: 'Email' },
  ];

  describe('getServiceCategories', () => {
    it('returns the unique categories, sorted', () => {
      expect(getServiceCategories(services)).toEqual(['Email', 'Messaging']);
    });
  });

  describe('filterServices', () => {
    it('returns everything when search and category are both empty', () => {
      expect(filterServices(services, '', '')).toHaveLength(3);
    });

    it('matches by name, case-insensitively', () => {
      expect(filterServices(services, 'whats', '')).toEqual([services[0]]);
    });

    it('matches by code', () => {
      expect(filterServices(services, 'tg', '')).toEqual([services[1]]);
    });

    it('filters by category', () => {
      expect(filterServices(services, '', 'Email')).toEqual([services[2]]);
    });

    it('applies both filters together', () => {
      expect(filterServices(services, 'wa', 'Email')).toEqual([]);
      expect(filterServices(services, 'wa', 'Messaging')).toEqual([services[0]]);
    });
  });
});
