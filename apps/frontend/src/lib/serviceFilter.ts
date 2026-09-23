/**
 * Shared by HomePricingGrid and PricingPageGrid, which previously each
 * carried their own copy of this exact category-derivation + name/code/
 * category filter logic — a fix applied to one silently wouldn't apply to
 * the other.
 */
interface FilterableService {
  code: string;
  name: string;
  category: string;
}

export function getServiceCategories<T extends FilterableService>(
  services: T[],
): string[] {
  return Array.from(new Set(services.map((s) => s.category))).sort();
}

export function filterServices<T extends FilterableService>(
  services: T[],
  search: string,
  category: string,
): T[] {
  const q = search.trim().toLowerCase();
  return services.filter((s) => {
    const matchesQuery =
      !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q);
    const matchesCategory = !category || s.category === category;
    return matchesQuery && matchesCategory;
  });
}
