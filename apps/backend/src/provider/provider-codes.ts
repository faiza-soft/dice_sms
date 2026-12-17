import type { PrismaService } from '../prisma/prisma.service';

/**
 * ProviderAccount.id -> short code ("G", "T", ...), for the few users an
 * admin has allowed to see which provider is behind a price. Null for
 * everyone else, guests included — callers must then leave the code out of
 * the response entirely, not just have the page hide it.
 */
export async function visibleProviderCodes(
  prisma: PrismaService,
  userId: string | undefined,
): Promise<Map<string, string> | null> {
  if (!userId) return null;
  const viewer = await prisma.user.findUnique({
    where: { id: userId },
    select: { showProviderCode: true },
  });
  if (!viewer?.showProviderCode) return null;
  const accounts = await prisma.providerAccount.findMany({
    where: { shortCode: { not: null } },
    select: { id: true, shortCode: true },
  });
  return new Map(accounts.map((a) => [a.id, a.shortCode!]));
}
