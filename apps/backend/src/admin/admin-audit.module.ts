import { Module } from '@nestjs/common';
import { AdminAuditLogController } from './admin-audit-log.controller';
import { AdminAuditService } from './admin-audit.service';

/**
 * AdminAuditService is a cross-cutting dependency — every other admin
 * sub-module's write-path service injects it to log the mutation — so it
 * gets its own small module the others import, rather than being
 * redeclared as a provider in each of them (docs/CODE_REVIEW.md A-4).
 */
@Module({
  controllers: [AdminAuditLogController],
  providers: [AdminAuditService],
  exports: [AdminAuditService],
})
export class AdminAuditModule {}
