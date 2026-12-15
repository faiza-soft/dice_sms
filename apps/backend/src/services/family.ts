/**
 * Which member of a Service.familyKey group stands for the whole group: the
 * designated primary (code === familyKey) when it's there, otherwise the
 * cheapest member that offers long-term rental — so a cheaper short-term-only
 * provider joining the group doesn't hide that option — otherwise the
 * cheapest. Shared by the catalog and bookmarks so both name the same code.
 */
export function pickFamilyPrimary<
  T extends {
    code: string;
    familyKey: string | null;
    basePriceCents: number;
    ltrDailyPriceCents: number | null;
  },
>(members: T[]): T {
  const cheapestFirst = [...members].sort(
    (a, b) => a.basePriceCents - b.basePriceCents,
  );
  return (
    members.find((m) => m.code === m.familyKey) ??
    cheapestFirst.find((m) => m.ltrDailyPriceCents) ??
    cheapestFirst[0]
  );
}
