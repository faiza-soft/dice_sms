/**
 * Category is a free-text field (see BlogPost.category in schema.prisma), not
 * a fixed enum, so pills can't be colored by a hardcoded name→color map —
 * that would silently fall back to grey for every new category an admin
 * types in. Instead, hash the string to a stable pick from a small fixed
 * palette: same category always renders the same color, no code changes
 * needed as new categories get added.
 */
const PALETTE = [
  { bg: 'bg-blue-50', text: 'text-blue-600', dot: 'bg-blue-500' },
  { bg: 'bg-emerald-50', text: 'text-emerald-600', dot: 'bg-emerald-500' },
  { bg: 'bg-violet-50', text: 'text-violet-600', dot: 'bg-violet-500' },
  { bg: 'bg-amber-50', text: 'text-amber-600', dot: 'bg-amber-500' },
  { bg: 'bg-rose-50', text: 'text-rose-600', dot: 'bg-rose-500' },
] as const;

export function categoryColor(category: string) {
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = (hash * 31 + category.charCodeAt(i)) | 0;
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}
