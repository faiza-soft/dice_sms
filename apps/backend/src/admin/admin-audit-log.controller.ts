import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { StaffOrAdmin } from '../auth/decorators/admin-only.decorator';
import { AdminAuditService } from './admin-audit.service';
import { ListQueryDto } from '../common/dto/list-query.dto';

/** Read-only view of AdminAuditLog — see AdminAuditService.findAll for the docs C-28 context. */
@ApiTags('admin-audit-log')
@StaffOrAdmin()
@Controller('admin/audit-log')
export class AdminAuditLogController {
  constructor(private readonly adminAuditService: AdminAuditService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminAuditService.findAll(query);
  }
}
