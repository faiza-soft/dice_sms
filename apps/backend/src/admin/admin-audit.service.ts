import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';

@Injectable()
export class AdminAuditService {
  private readonly logger = new Logger(AdminAuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Best-effort side effect (ADR-005): every one of this method's ~29 call
   * sites across the admin module awaits it right after its own mutation
   * already committed. A bare prisma.adminAuditLog.create() here used to
   * propagate any failure (a transient DB error, an oversized `meta`
   * payload) straight out as an uncaught exception — turning an admin
   * action that had already succeeded (a content edit, a provider update)
   * into an apparent 500 to the caller. None of these are money, so losing
   * one audit row to a rare DB hiccup — loudly logged for investigation —
   * is an acceptable trade for never reporting a false failure. Money-
   * critical mutations (e.g. AdminPaymentsService.refundRental) use
   * logDurable() instead, which can't be silently lost.
   */
  async log(
    adminId: string,
    action: string,
    target?: string,
    meta?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.prisma.adminAuditLog.create({
        data: { adminId, action, target, meta: meta as Prisma.InputJsonValue },
      });
    } catch (err) {
      this.logger.error(
        `Failed to write audit log (admin=${adminId}, action=${action}, target=${target}) — the underlying action already succeeded and was NOT rolled back: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /**
   * For money-critical mutations only (ADR-005) — writes an OutboxEvent
   * inside the CALLER's own transaction (same `tx` as the financial write
   * itself), instead of a direct AdminAuditLog insert, so the audit intent
   * is durable and committed atomically with the money movement it
   * describes. OutboxDispatcherCron creates the real AdminAuditLog row
   * afterward, with retry — it literally cannot fail the caller's request,
   * unlike log().
   */
  async logDurable(
    tx: Prisma.TransactionClient,
    adminId: string,
    action: string,
    target?: string,
    meta?: Record<string, unknown>,
  ): Promise<void> {
    await tx.outboxEvent.create({
      data: {
        routingKey: 'admin.audit.log',
        payload: { adminId, action, target, meta } as Prisma.InputJsonValue,
      },
    });
  }

  /** Was previously write-only from the interface's perspective (docs C-28: no UI to read this trail, only direct DB access). */
  async findAll({ page = 1, limit = 20, search = '' }: ListQueryDto) {
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    const where: Prisma.AdminAuditLogWhereInput = trimmedSearch
      ? {
          OR: [
            { action: { contains: trimmedSearch, mode: 'insensitive' } },
            { target: { contains: trimmedSearch, mode: 'insensitive' } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.adminAuditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.adminAuditLog.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }
}
